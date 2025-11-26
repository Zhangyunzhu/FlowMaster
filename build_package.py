"""
FlowMaster 打包脚本
自动创建可分发的应用程序包
"""
import os
import shutil
import subprocess
import sys

def clean_build():
    """清理之前的构建文件"""
    print("🧹 清理之前的构建文件...")
    dirs_to_clean = ['build', 'dist', '__pycache__', 'FlowMaster_build']
    for d in dirs_to_clean:
        if os.path.exists(d):
            shutil.rmtree(d)
            print(f"   ✅ 删除: {d}")
    
    # 删除 spec 文件
    if os.path.exists('FlowMaster.spec'):
        os.remove('FlowMaster.spec')
        print("   ✅ 删除: FlowMaster.spec")

def build_exe():
    """使用 PyInstaller 打包应用程序"""
    print("\n📦 开始打包应用程序...")
    
    # PyInstaller 命令
    cmd = [
        'pyinstaller',
        '--name=FlowMaster',
        '--onefile',  # 单文件模式
        '--windowed',  # 无控制台窗口
        '--clean',
        # 添加数据文件
        '--add-data=templates;templates',
        '--add-data=static;static',
        # 隐藏导入
        '--hidden-import=engineio.async_drivers.threading',
        '--hidden-import=socketio',
        '--hidden-import=flask',
        '--hidden-import=flask_socketio',
        '--hidden-import=pyautogui',
        '--hidden-import=pyperclip',
        '--hidden-import=pillow',
        '--hidden-import=PIL',
        # 主程序
        'app.py'
    ]
    
    # 检查是否有图标文件
    if os.path.exists('icon.ico'):
        cmd.insert(-1, '--icon=icon.ico')
        print("   ✅ 使用自定义图标")
    
    print(f"   执行命令: {' '.join(cmd)}")
    result = subprocess.run(cmd, capture_output=False)
    
    if result.returncode != 0:
        print("   ❌ 打包失败！")
        return False
    
    print("   ✅ 打包完成！")
    return True

def create_distribution():
    """创建分发文件夹"""
    print("\n📂 创建分发文件夹...")
    
    # 创建 FlowMaster_build 目录
    build_dir = 'FlowMaster_build'
    os.makedirs(build_dir, exist_ok=True)
    print(f"   ✅ 创建目录: {build_dir}")
    
    # 复制 exe 文件
    exe_src = os.path.join('dist', 'FlowMaster.exe')
    exe_dst = os.path.join(build_dir, 'FlowMaster.exe')
    if os.path.exists(exe_src):
        shutil.copy2(exe_src, exe_dst)
        print(f"   ✅ 复制: FlowMaster.exe")
    else:
        print(f"   ❌ 未找到: {exe_src}")
        return False
    
    # 需要复制的资源文件夹
    resource_dirs = ['flowconfig', 'comments']
    for dir_name in resource_dirs:
        if os.path.exists(dir_name):
            dst = os.path.join(build_dir, dir_name)
            shutil.copytree(dir_name, dst, dirs_exist_ok=True)
            print(f"   ✅ 复制: {dir_name}/")
        else:
            print(f"   ⚠️  不存在: {dir_name}/")
    
    # 复制使用说明
    if os.path.exists('使用说明.txt'):
        shutil.copy2('使用说明.txt', os.path.join(build_dir, '使用说明.txt'))
        print("   ✅ 复制: 使用说明.txt")
    
    # 创建 README
    readme_content = """# FlowMaster - 智能屏幕自动化工具

## 🚀 快速开始

1. 双击 `FlowMaster.exe` 启动应用
2. 应用会自动在浏览器中打开（http://localhost:5000）
3. 如果浏览器没有自动打开，请手动访问该地址

## 📁 文件说明

- `FlowMaster.exe` - 主程序
- `flowconfig/` - 流程配置文件夹（保存的工作流）
- `comments/` - 评语模板文件夹
- `使用说明.txt` - 详细使用说明

## ⚠️ 注意事项

- 首次运行可能需要几秒钟启动
- 请勿删除 flowconfig 和 comments 文件夹
- 关闭浏览器窗口不会关闭程序，请在托盘图标处退出

## 🛠️ 技术支持

- 开发者：作业纸AI
- 版本：1.0.0

---
Power by FlowMaster
"""
    with open(os.path.join(build_dir, 'README.md'), 'w', encoding='utf-8') as f:
        f.write(readme_content)
    print("   ✅ 创建: README.md")
    
    return True

def show_summary():
    """显示打包摘要"""
    print("\n" + "="*60)
    print("✅ 打包完成！")
    print("="*60)
    print(f"\n📦 分发文件夹: FlowMaster_build/")
    print(f"   - FlowMaster.exe (主程序)")
    print(f"   - flowconfig/ (流程配置)")
    print(f"   - comments/ (评语模板)")
    print(f"   - 使用说明.txt (使用文档)")
    print(f"   - README.md (简要说明)")
    
    build_dir = 'FlowMaster_build'
    if os.path.exists(build_dir):
        total_size = 0
        for dirpath, dirnames, filenames in os.walk(build_dir):
            for filename in filenames:
                filepath = os.path.join(dirpath, filename)
                total_size += os.path.getsize(filepath)
        
        size_mb = total_size / (1024 * 1024)
        print(f"\n📊 总大小: {size_mb:.2f} MB")
    
    print("\n🎉 现在可以将 FlowMaster_build 文件夹分享给其他人！")
    print("   用户只需要双击 FlowMaster.exe 即可运行")
    print("="*60 + "\n")

def main():
    """主函数"""
    print("="*60)
    print("🚀 FlowMaster 自动打包脚本")
    print("="*60)
    
    # 1. 清理构建文件
    clean_build()
    
    # 2. 打包应用程序
    if not build_exe():
        print("\n❌ 打包失败，请检查错误信息")
        sys.exit(1)
    
    # 3. 创建分发文件夹
    if not create_distribution():
        print("\n❌ 创建分发文件夹失败")
        sys.exit(1)
    
    # 4. 显示摘要
    show_summary()

if __name__ == '__main__':
    main()
