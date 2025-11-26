@echo off
chcp 65001 >nul
echo ============================================================
echo 🚀 FlowMaster 自动打包工具
echo ============================================================
echo.

REM 检查 Python 是否安装
python --version >nul 2>&1
if errorlevel 1 (
    echo ❌ 错误: 未检测到 Python，请先安装 Python
    pause
    exit /b 1
)

REM 检查 PyInstaller 是否安装
python -c "import PyInstaller" >nul 2>&1
if errorlevel 1 (
    echo 📦 正在安装 PyInstaller...
    pip install pyinstaller
)

REM 运行打包脚本
echo.
echo 📦 开始打包...
echo.
python build_package.py

echo.
echo ============================================================
echo 打包完成！按任意键退出...
echo ============================================================
pause >nul
