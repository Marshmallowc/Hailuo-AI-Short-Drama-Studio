"""Service for exporting script data to Microsoft Word (.docx)."""

import io
import re
from docx import Document
from docx.shared import Pt, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from models.schema import ProjectSchema

def _clean_uuids(text: str | None) -> str:
    """Helper to remove UUID strings from text descriptions."""
    if not text:
        return ""
    # Matches typical UUID4 pattern, with or without surrounding half/full-width brackets/parens
    uuid_pattern = r"[(（\[]?[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}[)）\]]?"
    out = re.sub(uuid_pattern, "", text)
    # Clean up empty parentheses or brackets left behind
    out = re.sub(r"\s*[(（]\s*[)）]", "", out)
    out = re.sub(r"\s*[\[]\s*[\]]", "", out)
    return out.strip()

def generate_docx(project: ProjectSchema) -> io.BytesIO:
    """Generate a structured Word document from a ProjectSchema."""
    doc = Document()

    # --- Cover Section ---
    title = doc.add_heading(project.title, 0)
    title.alignment = WD_ALIGN_PARAGRAPH.CENTER

    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    run = p.add_run(f"类型: {project.genre}")
    run.font.size = Pt(14)
    run.font.color.rgb = RGBColor(0x66, 0x66, 0x66)

    doc.add_heading("剧目梗概 / Synopsis", level=1)
    doc.add_paragraph(project.synopsis)

    # --- Characters (Optional but good to have) ---
    if project.characters:
        import os
        from docx.shared import Inches
        
        doc.add_heading("角色表 / Characters", level=1)
        # Use a base path for local uploads (consistent with main.py mounting)
        upload_base = "/Users/a1234/Marsh/myProject/hailuo/backend/uploads"

        for char in project.characters:
            cp = doc.add_paragraph()
            name_run = cp.add_run(f"{char.name} ({char.role})")
            name_run.bold = True
            
            # Add character image if available
            if char.image_url:
                # Resolve local path. 
                # e.g. /uploads/char_abc.png -> /path/to/backend/uploads/char_abc.png
                filename = os.path.basename(char.image_url)
                local_path = os.path.join(upload_base, filename)
                
                if os.path.exists(local_path):
                    try:
                        doc.add_picture(local_path, width=Inches(1.5))
                    except Exception as e:
                        # Log and skip if corrupted
                        print(f"Failed to add picture {local_path}: {e}")
            
            cp.add_run(f"\n{char.description or ''}")

    # --- Episodes ---
    for ep in project.episodes:
        doc.add_page_break()
        doc.add_heading(f"第 {ep.episode_index + 1} 集: {ep.title}", level=1)
        
        syn_p = doc.add_paragraph()
        syn_run = syn_p.add_run(f"本集摘要: {ep.synopsis}")
        syn_run.italic = True
        syn_run.font.color.rgb = RGBColor(0x88, 0x88, 0x88)

        # --- Shots ---
        for shot in ep.shots:
            # Shot Header
            doc.add_heading(f"分镜 {shot.shot_index + 1}", level=2)
            
            # Sequence Blocks
            if shot.first_frame:
                # Start Frame
                sp = doc.add_paragraph()
                tag = sp.add_run("[起始 / START] ")
                tag.bold = True
                tag.font.color.rgb = RGBColor(0x00, 0x47, 0xAB) # Blueprint Blue
                sp.add_run(_clean_uuids(shot.first_frame))

                # End Frame
                ep = doc.add_paragraph()
                tag = ep.add_run("[终点 / END] ")
                tag.bold = True
                tag.font.color.rgb = RGBColor(0x1E, 0x1B, 0x4B) # Deep Indigo
                ep.add_run(_clean_uuids(shot.last_frame or ""))
                
                # Action Beats (Timeline)
                if shot.action_beats:
                    bp = doc.add_paragraph()
                    tag = bp.add_run("[时间轴 / TIMELINE] ")
                    tag.bold = True
                    tag.font.color.rgb = RGBColor(0x00, 0x52, 0xD9) # Hailuo Blue
                    bp.add_run(_clean_uuids(shot.action_beats))
            else:
                # Fallback to Prompt
                pp = doc.add_paragraph()
                tag = pp.add_run("[剧本描述] ")
                tag.bold = True
                pp.add_run(shot.prompt)

            # Technical Specs
            tech_p = doc.add_paragraph()
            cam_run = tech_p.add_run("摄影: ")
            cam_run.bold = True
            tech_p.add_run(shot.camera_meta or shot.camera_instruction or "AI 自动运镜")
            
            env_run = tech_p.add_run(" | 环境: ")
            env_run.bold = True
            tech_p.add_run(shot.env_meta or "电影级光影")

            format_p = doc.add_paragraph()
            format_run = format_p.add_run(f"时长: {shot.duration}s | 分辨率: {shot.resolution} | 风格: 超写实渲染")
            format_run.font.size = Pt(9)
            format_run.font.color.rgb = RGBColor(0x99, 0x99, 0x99)

    # Save to buffer
    target = io.BytesIO()
    doc.save(target)
    target.seek(0)
    return target
