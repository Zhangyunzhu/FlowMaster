"""
将 logo.png 转换为 icon.ico
"""
from PIL import Image
import os

def create_icon():
    """创建应用图标"""
    logo_path = os.path.join('static', 'logo.png')
    icon_path = 'icon.ico'
    
    if not os.path.exists(logo_path):
        print(f"❌ 未找到 logo 文件: {logo_path}")
        return False
    
    try:
        print(f"📷 正在转换 {logo_path} -> {icon_path}")
        
        # 打开图片
        img = Image.open(logo_path)
        
        # 转换为 RGBA 模式（如果不是的话）
        if img.mode != 'RGBA':
            img = img.convert('RGBA')
        
        # 创建多个尺寸的图标
        icon_sizes = [(16, 16), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)]
        
        # 保存为 ico 格式
        img.save(icon_path, format='ICO', sizes=icon_sizes)
        
        print(f"✅ 图标创建成功: {icon_path}")
        return True
        
    except Exception as e:
        print(f"❌ 创建图标失败: {e}")
        return False

if __name__ == '__main__':
    create_icon()
