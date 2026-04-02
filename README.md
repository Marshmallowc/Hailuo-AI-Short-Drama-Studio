# Hailuo AI Short Drama Studio | 海螺 AI 短剧工作室

[English](#english) | [中文](#chinese)

---

<a name="english"></a>

## English

Hailuo AI Short Drama Studio is a professional, open-source web application designed to streamline the creation of high-quality AI short dramas. By integrating the MiniMax Hailuo video generation API and advanced LLM director agents (such as DeepSeek), the platform automates the entire workflow from initial concept to a structured, shot-by-shot script and final parallel video generation.

### Key Features

*   **Intelligent Director Agent**: Automatically transforms creative ideas into detailed multi-episode scripts, including scene descriptions, character movements, and camera directions.
*   **Parallel Shot Generation**: Supports simultaneous generation of up to 30 shots per episode via MiniMax API, significantly reducing production time.
*   **Character Consistency Library**: A dedicated module to manage character profiles (images, gender, personality), ensuring visual consistency across all generated shots.
*   **Real-time Streaming Interface**: Built with WebSockets and modern React patterns to provide live updates on generation progress with a polished user experience.
*   **Structured Shot Breakdown**: Specifically optimized for the 6-10s duration of modern AI video models, ensuring every second counts.

### Architecture

The project follows a modern monorepo structure:

*   **Backend**: Python FastAPI with asynchronous task management and SQLAlchemy (SQLite).
*   **Frontend**: React 18 with Vite and TypeScript, featuring a performance-optimized UI.
*   **AI Engine**: Integrates with OpenAI-compatible LLMs for scripting and MiniMax for video synthesis.

### Quick Start

#### Backend Setup

1.  Navigate to the backend directory and create a virtual environment:
    ```bash
    cd backend
    python3 -m venv venv
    source venv/bin/activate
    ```
2.  Install dependencies:
    ```bash
    pip install -r requirements.txt
    ```
3.  Configure environment variables:
    ```bash
    cp .env.example .env
    # Fill in MINIMAX_API_KEY and LLM_API_KEY
    ```
4.  Run the development server:
    ```bash
    uvicorn main:app --reload
    ```

#### Frontend Setup

1.  Navigate to the frontend directory:
    ```bash
    cd frontend
    npm install
    ```
2.  Launch the application:
    ```bash
    npm run dev
    ```

### License

This project is licensed under the MIT License.

---

<a name="chinese"></a>

## 中文

海螺 AI 短剧工作室是一个专业的开源 Web 应用，旨在简化高质量 AI 短剧的创作流程。通过集成 MiniMax 海螺视频生成 API 和先进的 LLM 导演智能体（如 DeepSeek），该平台实现了从创意构思到结构化分镜剧本生成，再到并行视频合成的全自动化工作流。

### 核心特性

*   **智能导演智能体**: 自动将创意灵感转化为详细的多集剧本，包括场景描述、人物动作及运镜指令。
*   **并行分镜生成**: 支持通过 MiniMax API 并行生成单集多达 30 个分镜，极大缩短制作周期。
*   **角色一致性库**: 专属模块管理角色档案（图片、性别、性格），确保所有生成分镜中的视觉一致性。
*   **实时流式界面**: 基于 WebSocket 和现代 React 模式构建，提供实时生成进度反馈和流畅的用户体验。
*   **结构化分镜拆解**: 针对现代 AI 视频模型 6-10 秒的生成长度进行深度优化，确保每一秒都在讲述故事。

### 技术架构

项目采用现代化的单仓（Monorepo）结构：

*   **后端**: 基于 Python FastAPI，具备异步任务管理和 SQLAlchemy (SQLite) 支持。
*   **前端**: 基于 React 18 + Vite + TypeScript，提供高性能的响应式界面。
*   **AI 引擎**: 集成 OpenAI 兼容的 LLM 进行剧本创作，使用 MiniMax 进行视频合成。

### 快速入门

#### 后端配置

1.  进入后端目录并创建虚拟环境：
    ```bash
    cd backend
    python3 -m venv venv
    source venv/bin/activate
    ```
2.  安装依赖库：
    ```bash
    pip install -r requirements.txt
    ```
3.  配置环境变量：
    ```bash
    cp .env.example .env
    # 填充 MINIMAX_API_KEY 和 LLM_API_KEY
    ```
4.  启动开发服务器：
    ```bash
    uvicorn main:app --reload
    ```

#### 前端配置

1.  进入前端目录：
    ```bash
    cd frontend
    npm install
    ```
2.  启动应用：
    ```bash
    npm run dev
    ```

### 开源协议

本项目采用 MIT 开源协议。
