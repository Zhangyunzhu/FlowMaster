@echo off
chcp 65001 >nul
echo ========================================
echo   屏幕自动化控制神器 - 安装程序
echo ========================================
echo.

echo [1/3] 检查Python环境...
python --version
if errorlevel 1 (
    echo.
    echo ❌ 错误: 未检测到Python！
    echo 请先安装Python 3.8或更高版本
    echo 下载地址: https://www.python.org/downloads/
    pause
    exit /b 1
)

echo.
echo [2/3] 安装依赖包...
echo.
pip install -r requirements.txt

if errorlevel 1 (
    echo.
    echo ❌ 安装失败！请检查网络连接或使用国内镜像源
    echo.
    echo 使用清华镜像源重试:
    echo pip install -r requirements.txt -i https://pypi.tuna.tsinghua.edu.cn/simple
    pause
    exit /b 1
)

echo.
echo [3/3] 验证安装...
python -c "import flask, flask_socketio, pyautogui, PIL; print('✅ 所有依赖已正确安装！')"

if errorlevel 1 (
    echo ❌ 验证失败！
    pause
    exit /b 1
)

echo.
echo ========================================
echo   ✅ 安装完成！
echo ========================================
echo.
echo 使用方法:
echo   1. 双击运行 start.bat 启动服务
echo   2. 浏览器访问 http://localhost:5000
echo   3. 查看 README.md 了解详细使用说明
echo.
pause
