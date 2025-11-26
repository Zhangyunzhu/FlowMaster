# FlowMaster - 智能屏幕自动化工具

<div align="center">

![FlowMaster Logo](static/logo.png)

**让自动化更简单 | 可视化流程编辑 | 一键执行**

[![Python](https://img.shields.io/badge/Python-3.11+-blue.svg)](https://python.org)
[![Flask](https://img.shields.io/badge/Flask-3.0.0-green.svg)](https://flask.palletsprojects.com/)
[![License](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![Platform](https://img.shields.io/badge/Platform-Windows-lightgrey.svg)](https://github.com)

</div>

## ✨ 功能特性

### 🎨 可视化编辑
- **拖拽操作** - 直接在截图上添加动作
- **实时预览** - 所见即所得的编辑体验
- **多截图管理** - 支持多个截图间切换

### 🤖 智能自动化
- **8种动作类型** - 点击、滚动、输入、复制等
- **变量系统** - 提取文本并在后续步骤中使用
- **随机功能** - 随机打分、随机评语

### 🔄 流程管理
- **保存/加载** - 流程配置持久化存储
- **循环执行** - 支持多轮自动执行
- **实时日志** - WebSocket 实时反馈

### 🎯 现代化界面
- **科技感设计** - Tailwind CSS + 渐变背景
- **响应式布局** - 适配不同屏幕尺寸
- **毛玻璃效果** - 现代化视觉体验

## 🚀 快速开始

### 方式一：使用可执行文件（推荐）

1. **下载发布版本**
   ```bash
   # 下载 FlowMaster_build.zip
   # 解压到任意目录
   ```

2. **运行应用**
   ```bash
   # 双击 FlowMaster.exe
   # 自动打开浏览器访问 http://localhost:5000
   ```

### 方式二：从源码运行

1. **克隆仓库**
   ```bash
   git clone https://github.com/your-username/FlowMaster.git
   cd FlowMaster
   ```

2. **安装依赖**
   ```bash
   pip install -r requirements.txt
   ```

3. **启动应用**
   ```bash
   python app.py
   # 或者
   start.bat
   ```

4. **访问应用**
   ```
   http://localhost:5000
   ```

## 📋 系统要求

### 运行环境
- **操作系统**: Windows 7/10/11 (64位)
- **Python**: 3.11+ (源码运行)
- **浏览器**: Chrome, Edge, Firefox 等现代浏览器

### 硬件要求
- **内存**: 最小 4GB RAM
- **存储**: 最小 100MB 可用空间
- **网络**: 本地网络访问 (localhost:5000)

## 🎯 使用指南

### 1. 截图捕获
- 设置延迟时间（默认 3 秒）
- 点击"捕获屏幕"按钮
- 等待倒计时完成

### 2. 添加动作
- 从右侧工具箱拖拽动作图标
- 放置到截图上的目标位置
- 配置动作参数

### 3. 执行流程
- 设置循环次数
- 点击"开始执行"
- 查看实时执行日志

### 4. 保存流程
- 点击"保存流程"
- 输入流程名称
- 配置文件自动保存

## 🛠️ 动作类型

| 动作 | 图标 | 功能描述 | 配置参数 |
|------|------|----------|----------|
| 点击 | 🎯 | 鼠标左键点击 | 坐标位置 |
| 滚动 | 📜 | 页面滚动 | 距离/到底部 |
| 打分 | ✏️ | 随机分数输入 | 最小值、最大值 |
| 评语 | 💬 | 随机评语粘贴 | 评语主题 |
| 输入 | ⌨️ | 文本输入 | 文本内容、变量 |
| 复制 | ✂️ | 选取文本复制 | 长度、变量名 |
| 等待 | ⏱️ | 延迟执行 | 等待时间(ms) |
| 刷新 | 🔄 | 刷新当前页面 | - |

## 🔧 高级功能

### 变量系统
```javascript
// 选取复制动作提取文本到变量 'a'
{
  "type": "extract",
  "config": {
    "variable": "a",
    "length": 200,
    "mode": "text"
  }
}

// 输入动作使用变量
{
  "type": "type", 
  "config": {
    "text": "学生回答: {a}"
  }
}
```

### 评语库管理
```
comments/
├── Python.txt          # Python 相关评语
├── 机器学习.txt        # 机器学习评语  
├── 深度学习.txt        # 深度学习评语
└── 通用.txt            # 通用评语
```

## 📦 项目结构

```
FlowMaster/
├── app.py                    # Flask 后端主程序
├── requirements.txt          # Python 依赖
├── templates/               # HTML 模板
│   ├── index.html           # 主界面
│   └── features.html        # 功能介绍
├── static/                  # 静态资源
│   ├── app.js              # 前端核心逻辑
│   └── logo.png            # 应用 Logo
├── flowconfig/             # 流程配置文件
├── comments/               # 评语模板库
└── 开发工具/
    ├── build_package.py    # 自动打包脚本
    ├── create_icon.py      # 图标生成
    └── 打包应用.bat        # 一键打包
```

## 🎨 技术栈

### 后端
- **Flask 3.0.0** - Web 框架
- **Flask-SocketIO 5.3.5** - WebSocket 实时通信
- **PyAutoGUI 0.9.54** - 鼠标键盘自动化
- **Pyperclip 1.8.2** - 剪贴板操作
- **Pillow 10.1.0** - 图像处理

### 前端  
- **Tailwind CSS** - 现代化样式框架
- **Socket.IO Client** - WebSocket 客户端
- **Vanilla JavaScript** - 纯 JS 实现
- **Font Awesome 6.4** - 图标库

### 打包
- **PyInstaller 6.17** - Python 应用打包
- **Replicate MCP** - AI Logo 生成

## 🤝 贡献指南

### 开发环境设置
```bash
# 1. Fork 项目
# 2. 克隆到本地
git clone https://github.com/your-username/FlowMaster.git

# 3. 创建开发分支
git checkout -b feature/new-feature

# 4. 安装依赖
pip install -r requirements.txt

# 5. 启动开发服务器
python app.py
```

### 提交规范
```bash
# 功能添加
git commit -m "feat: 添加新的动作类型"

# Bug 修复  
git commit -m "fix: 修复截图缩放问题"

# 文档更新
git commit -m "docs: 更新安装说明"
```

## 📄 许可证

本项目采用 [MIT 许可证](LICENSE) 开源。

## 🙏 致谢

- **Flask** - 优秀的 Python Web 框架
- **PyAutoGUI** - 强大的自动化库
- **Tailwind CSS** - 现代化的 CSS 框架
- **Font Awesome** - 丰富的图标库
- **Replicate** - AI 驱动的 Logo 设计

## 📞 联系方式

- **开发者**: 作业纸AI
- **项目主页**: [GitHub Repository](https://github.com/your-username/FlowMaster)
- **问题反馈**: [Issues](https://github.com/your-username/FlowMaster/issues)
- **功能建议**: [Discussions](https://github.com/your-username/FlowMaster/discussions)

---

<div align="center">

**⭐ 如果这个项目对您有帮助，请给个 Star！**

**Power by FlowMaster - 让自动化更简单** 🚀

</div>
