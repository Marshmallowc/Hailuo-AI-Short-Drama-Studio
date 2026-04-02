"""Director Agent — converts a user's creative idea into a structured film script.

The agent calls the LLM with a detailed system prompt requesting a JSON response
conforming to ProjectSchema. The output is validated with Pydantic before being
returned to the caller.
"""

from __future__ import annotations

import logging
import json

from models.schema import EpisodeSchema, ProjectSchema, ShotSchema, VideoDuration, CharacterSchema
from services.llm_client import llm_client

import re

logger = logging.getLogger(__name__)

def _strip_uuids(text: str | None) -> str:
    """Remove UUID strings from text to prevent ID clutter in descriptions."""
    if not text:
        return ""
    # Matches typical UUID4 pattern, with or without surrounding half/full-width brackets/parens
    uuid_pattern = r"[(（\[]?[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}[)）\]]?"
    out = re.sub(uuid_pattern, "", text)
    # Also clean up trailing/leading parenthetical artifacts like " ()" or "（）"
    out = re.sub(r"\s*[(（]\s*[)）]", "", out)
    out = re.sub(r"\s*[\[]\s*[\]]", "", out)
    return out.strip()

_OUTLINE_SYSTEM_PROMPT = """\
你是一位资深的短剧导演和编剧，擅长创作引人入胜、节奏紧凑的精品短剧。
你的任务是根据用户的创意，生成一个完整的剧本大纲，并识别出剧中的核心角色。

规则：
1. 剧本项目标题 (title) 和总梗概 (synopsis) 必须使用中文。
2. 根据集数要求，为每一集生成标题和剧情摘要（不含具体分镜）。
3. **视觉风格基调**：全剧应定位为**极致超写实 (Hyper-realistic)** 电影质感，剧情规划时应考虑这种高质感的视觉表现力。
4. **短剧黄金准则 (No Dull Moments)**：
   - **前3秒生死线**：剧本开头必须有强力的动作或悬念直接切入。
   - **高密冲突**：每集必须包含至少 2 个小反转或 1 个重大冲突升级。
   - **强钩子结尾**：每集结尾必须留下诱导用户点击下一集的强悬念。
5. **角色识别**：识别出剧中的“主角 (protagonist)”和“主要配角 (supporting)”。
5. 为每个角色提供：姓名、角色定位、外貌/身材描述、性格特征。
6. 你必须只返回有效的 JSON。

响应格式：
{
  "title": "剧本名",
  "genre": "类型",
  "synopsis": "项目总梗概",
  "characters": [
    {
      "name": "角色姓名",
      "role": "protagonist 或 supporting",
      "gender": "male or female",
      "body_type": "身材/长相描述",
      "personality": "性格描述",
      "description": "其他背景/习惯描述"
    }
  ],
  "episodes": [
    {
      "episode_index": 0,
      "title": "单集标题",
      "synopsis": "本集剧情摘要"
    }
  ]
}
"""

_EPISODE_DETAIL_SYSTEM_PROMPT = """\
你是一位具备顶级好莱坞水准的电影摄影指导 (DP) 和导演。
你的任务是根据提供的剧本大纲和当前剧集的摘要，为该集生成极具视觉冲击力和电影质感的分镜设计。

规则：
1. **分镜数量控制**：本集的目标总时长约为 **{total_seconds}秒**。
2. **叙事节奏**：请根据剧情需要自主决定分镜数量。如果是紧张、快节奏的场景，分镜应当短促而多；如果是舒缓、长镜头的场景，分镜应当悠长。
3. **核心要求**：分镜的数量和时长应自然衔接，最终填满总时长。参考目标分镜数为 **{shots_count}个** 前后。
4. **禁止 ID 泄露**：在所有文本描述（prompt, first_frame, last_frame）中，**严禁包含角色的 ID 或 UUID 字符串**。仅使用角色姓名进行描述。
5. **画面风格与节奏**：
   - 必须追求**极致的超写实风格 (Hyper-realistic)**，模拟 Arri Alexa 或 RED V-Raptor 电影摄像机的原始素材质感。
   - **动态平衡**：禁止连续两个分镜都是静态对话。每隔 3 个分镜必须有一个中景/全景的大幅调度，或动作节拍的急剧转场。
   - 画面应具备复杂的纹理（皮肤毛孔、丝绸光泽、金属锈迹）、多层次的体积光和真实的物理交互。
6. **内容要求**：
   - 每个分镜必须明确描述其“起始状态 (first_frame)”和“结束状态 (last_frame)”。
   - **首帧 (first_frame)**：描述镜头开启时的静态或动态起始构图。明确谁在干啥，或者环境的初始状态。
   - **尾帧 (last_frame)**：描述 shot 结束时的最终画面构态。
   - **动作节拍 (action_beats)**：将当前分镜的时长拆解为 2-3 个关键动作阶段。
   - **核心要求**：动作节拍的时间点由你根据剧情节奏**自主决定**，精确到 **0.1s**。
     格式要求：`[0.0s - 1.5s]: 动作 A; [1.5s - 4.2s]: 动作 B; [4.2s - 6.0s]: 动作 C`。
7. **技术参数指标**：
   - **摄影参数 (camera_meta)**：使用专业术语，如焦距 (e.g., 35/50/85mm), 景深 (f/1.8), 动态 (Dolly, Pan, Tilt, Rack Focus) 等。
   - **环境元数据 (env_meta)**：描述光影调性 (Golden Hour, Cyberpunk Blue, Chiaroscuro), 材质表现 (Subsurface scattering, Ray-traced reflections) 等。
8. **语言要求**：所有描述（prompt, first_frame, last_frame, action_beats, camera_meta, env_meta）均使用**中文**。
9. **角色一致性**：根据提供的“项目角色列表”精确描述人物特征。在 `main_character_id` 中填入核心角色的 ID。
10. **响应格式**：必须返回有效的 JSON 数组。

响应格式参考：
[
  {{
    "shot_index": 0,
    "prompt": "全案总描述...",
    "first_frame": "首帧描述...",
    "last_frame": "尾帧描述...",
    "action_beats": "[0.0s - 1.8s]: 男子推门而入，光影晃动; [1.8s - 3.5s]: 他停下脚步，环顾四周，面露疑色; [3.5s - 6.0s]: 他深吸一口气，走向吧台。",
    "camera_meta": "85mm 定焦特写...",
    "env_meta": "赛博朋克深蓝...",
    "camera_instruction": "[推入]",
    "duration": 6,
    "resolution": "1080P",
    "main_character_id": "char_0"
  }}
]
"""

_RHYTHM_ANALYSIS_SYSTEM_PROMPT = """\
你是一位拥有 10 亿次播放量的爆款短剧“节奏审计师”。
你的任务是根据提供的分镜内容，分析每一集的叙事节奏，识别“尿点”并给出优化建议。

核心规则：
1. **分数评定 (0-100)**：根据剧本的紧凑程度、钩子强度和视觉动效打分。
2. **亮点识别**：标记出最能留住用户的“钩子”或“反转”。
3. **尿点扫描**：标记出画面沉闷、信息量低、动作缓慢的分镜索引。
4. **黄金 3 秒法则**：检查第 0 个分镜是否具备足够的吸引力。

**你必须返回以下格式的 JSON 对象：**
{
  "score": 85,
  "summary": "本集节奏整体紧实，开篇钩子有力，但中期存在 10 秒左右的对话冗余。",
  "highlights": [
    {
      "shot_index": 0,
      "type": "hook",
      "description": "开场即展现核心冲突，立即抓住用户注意力。"
    }
  ],
  "risks": [
    {
      "shot_index": 12,
      "risk_level": "medium",
      "reason": "此处对白过长，画面缺乏调度，容易造成用户流失。",
      "fix_suggestion": "建议增加一个特写镜头或环境音效切换来打破沉闷。"
    }
  ]
}
"""


async def generate_outline(
    idea: str,
    num_episodes: int = 1,
    episode_duration_min: int = 3,
) -> ProjectSchema:
    """第一步：生成剧本大纲、剧集列表和角色列表。"""
    user_prompt = (
        f"创意想法: {idea}\n"
        f"要求：共 {num_episodes} 集，每集目标时长约 {episode_duration_min} 分钟。"
    )
    raw = await llm_client.chat_completion_json(
        system_prompt=_OUTLINE_SYSTEM_PROMPT,
        user_prompt=user_prompt,
        temperature=0.8,
        max_tokens=4096,
    )
    # Ensure shots field exists (empty)
    for ep in raw.get("episodes", []):
        ep["shots"] = []
    
    # Assign temporary IDs to characters for schema validation if they don't have them
    for i, char in enumerate(raw.get("characters", [])):
        if "id" not in char:
            char["id"] = f"char_{i}"
    
    # Explicitly set duration min in the result so it persists correctly
    raw["episode_duration_min"] = episode_duration_min
    
    return ProjectSchema.model_validate(raw)


async def generate_episode_detail_stream(
    project_synopsis: str,
    episode_title: str,
    episode_synopsis: str,
    episode_index: int,
    characters: list[CharacterSchema] = [],
    shots_count: int = 30,
):
    """第二步（流式）：为特定剧集生成详细分镜。"""
    char_context = "\n".join([f"- ID: {c.id}, 姓名: {c.name}, 角色: {c.role}, 描述: {c.description}, 身材: {c.body_type}, 性格: {c.personality}" for c in characters])
    
    user_prompt = (
        f"项目总梗概: {project_synopsis}\n"
        f"项目角色列表:\n{char_context}\n"
        f"当前集标题: {episode_title}\n"
        f"当前集摘要: {episode_synopsis}\n"
        f"强制要求: 本集必须正好生成 {shots_count} 个分镜，每个 6 秒。不多不少。"
    )
    
    logger.info("Starting episode detail stream for project %s episode %s (Target Shots: %s)", project_synopsis[:50], episode_index, shots_count)
    
    buffer = ""
    parsed_indices = set()
    
    async for chunk in llm_client.chat_completion_stream(
        system_prompt=_EPISODE_DETAIL_SYSTEM_PROMPT.format(
            shots_count=shots_count, 
            total_seconds=shots_count * 6
        ),
        user_prompt=user_prompt,
        temperature=0.7,
        max_tokens=8192,
    ):
        buffer += chunk
        
        # Robust JSON extraction: look for objects {...}
        while True:
            start = buffer.find("{")
            if start == -1:
                break
            
            # Find the balancing closing brace
            brace_count = 0
            end = -1
            for i in range(start, len(buffer)):
                if buffer[i] == "{":
                    brace_count += 1
                elif buffer[i] == "}":
                    brace_count -= 1
                    if brace_count == 0:
                        end = i
                        break
            
            if end == -1:
                break # Wait for more data
            
            obj_candidate = buffer[start : end + 1]
            buffer = buffer[end + 1 :] # Advance buffer
            
            try:
                shot_data = json.loads(obj_candidate)
                idx = shot_data.get("shot_index")
                
                if idx is not None and idx not in parsed_indices:
                    # Enforce hard limit
                    if len(parsed_indices) >= shots_count:
                        return

                    parsed_indices.add(idx)
                    logger.info("Parsing shot %s for episode %s", idx, episode_index)
                    
                    # Data Coercion & Cleaning
                    shot_data["prompt"] = _strip_uuids(str(shot_data.get("prompt", "")))
                    shot_data["first_frame"] = _strip_uuids(str(shot_data.get("first_frame", "")))
                    shot_data["last_frame"] = _strip_uuids(str(shot_data.get("last_frame", "")))
                    shot_data["action_beats"] = _strip_uuids(str(shot_data.get("action_beats", "")))
                    
                    # Fix Enum fields if LLM returns strings like "6s"
                    d_val = shot_data.get("duration")
                    if isinstance(d_val, str):
                        shot_data["duration"] = 6 if "6" in d_val else 10
                    
                    r_val = shot_data.get("resolution")
                    if isinstance(r_val, str):
                        shot_data["resolution"] = "1080P" if "1080" in r_val else "768P"

                    try:
                        yield ShotSchema.model_validate(shot_data)
                    except Exception as ve:
                        logger.error("Validation failed for shot %s: %s", idx, ve)
                        
            except (json.JSONDecodeError, ValueError) as e:
                # If it's not valid JSON, we just discard this attempt
                continue


async def generate_episode_detail(
    project_synopsis: str,
    episode_title: str,
    episode_synopsis: str,
    episode_index: int,
    characters: list[CharacterSchema] = [],
    shots_count: int = 30,
) -> list[ShotSchema]:
    """第二步（全量）：为特定剧集生成详细分镜任务。"""
    char_context = "\n".join([f"- ID: {c.id}, 姓名: {c.name}, 角色: {c.role}, 描述: {c.description}, 身材: {c.body_type}, 性格: {c.personality}" for c in characters])

    user_prompt = (
        f"项目总梗概: {project_synopsis}\n"
        f"项目角色列表:\n{char_context}\n"
        f"当前集标题: {episode_title}\n"
        f"当前集摘要: {episode_synopsis}\n"
        f"强制要求: 本集必须正好生成 {shots_count} 个分镜，每个 6 秒。不多不少。"
    )
    raw = await llm_client.chat_completion_json(
        system_prompt=_EPISODE_DETAIL_SYSTEM_PROMPT.format(shots_count=shots_count),
        user_prompt=user_prompt,
        temperature=0.7,
        max_tokens=8192,
    )
    
    # Validate each shot and enforce the limit
    shots = []
    # If LLM returns more than requested, we slice it
    raw_limited = raw[:shots_count] if isinstance(raw, list) else []
    
    for s in raw_limited:
        s["shot_index"] = len(shots)
        # Clean UUIDs
        s["prompt"] = _strip_uuids(s.get("prompt", ""))
        s["first_frame"] = _strip_uuids(s.get("first_frame", ""))
        s["last_frame"] = _strip_uuids(s.get("last_frame", ""))
        s["action_beats"] = _strip_uuids(s.get("action_beats", ""))
        
        shots.append(ShotSchema.model_validate(s))
    return shots


async def analyze_script_rhythm(
    project_synopsis: str,
    episode_title: str,
    shots: list[ShotSchema],
) -> dict:
    """对已生成的剧本分镜进行节奏审计与优化建议分析。"""
    
    # 构建精简的分镜文本供分析
    shots_context = "\n".join([
        f"- Shot {s.shot_index}: [动作] {s.first_frame} -> {s.last_frame}; [节拍] {s.action_beats}"
        for s in shots
    ])

    user_prompt = (
        f"项目背景: {project_synopsis}\n"
        f"本集标题: {episode_title}\n"
        f"待分析分镜列表:\n{shots_context}\n\n"
        "请根据短剧快节奏规律，给出节奏分析报告。"
    )

    analysis_raw = await llm_client.chat_completion_json(
        system_prompt=_RHYTHM_ANALYSIS_SYSTEM_PROMPT,
        user_prompt=user_prompt,
        temperature=0.3, # 较低温确保分析严谨
    )

    return analysis_raw
