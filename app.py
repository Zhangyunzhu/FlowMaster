"""
屏幕自动化控制工具 - Flask后端服务
支持实时屏幕捕获、WebSocket通信、自动化脚本执行
"""
import os
import json
import time
import base64
import threading
import re
import webbrowser
from datetime import datetime
from io import BytesIO

from flask import Flask, render_template, request, jsonify, send_from_directory
from flask_socketio import SocketIO, emit
from flask_cors import CORS
import pyautogui
import pyperclip
from PIL import Image, ImageDraw, ImageFont
import random

# 配置
app = Flask(__name__)
app.config['SECRET_KEY'] = 'screen_automation_secret_key_2024'
CORS(app)
socketio = SocketIO(app, cors_allowed_origins="*", async_mode='threading')

# 全局变量
is_running = False
current_task = None
execution_thread = None

# 安全设置：防止鼠标失控
pyautogui.FAILSAFE = True
pyautogui.PAUSE = 0.1

# ==================== 路由 ====================

@app.route('/')
def index():
    """主页面"""
    return render_template('index.html')

@app.route('/features')
def features():
    return render_template('features.html')

@app.route('/api/screenshot')
def get_screenshot():
    """获取当前屏幕截图"""
    try:
        delay = request.args.get('delay', 0, type=int)
        
        if delay > 0:
            # 延迟截图，给用户时间切换窗口
            time.sleep(delay)
        
        # 捕获屏幕
        screenshot = pyautogui.screenshot()
        
        # 转换为base64
        buffered = BytesIO()
        screenshot.save(buffered, format="PNG", optimize=True, quality=85)
        img_str = base64.b64encode(buffered.getvalue()).decode()
        
        # 获取屏幕尺寸
        screen_width, screen_height = pyautogui.size()
        
        return jsonify({
            'success': True,
            'image': f'data:image/png;base64,{img_str}',
            'width': screen_width,
            'height': screen_height
        })
    except Exception as e:
        return jsonify({'success': False, 'error': str(e)}), 500

@app.route('/api/mouse-position')
def get_mouse_position():
    """获取当前鼠标位置"""
    try:
        x, y = pyautogui.position()
        return jsonify({'success': True, 'x': x, 'y': y})
    except Exception as e:
        return jsonify({'success': False, 'error': str(e)}), 500

@app.route('/api/pixel-color', methods=['POST'])
def get_pixel_color():
    """获取指定位置的像素颜色"""
    try:
        data = request.json
        x = data.get('x')
        y = data.get('y')
        
        color = pyautogui.pixel(x, y)
        return jsonify({
            'success': True,
            'color': {'r': color[0], 'g': color[1], 'b': color[2]},
            'hex': '#{:02x}{:02x}{:02x}'.format(color[0], color[1], color[2])
        })
    except Exception as e:
        return jsonify({'success': False, 'error': str(e)}), 500

@app.route('/api/save-config', methods=['POST'])
def save_config():
    """保存配置文件"""
    try:
        data = request.json
        config_name = data.get('name', f'config_{int(time.time())}')
        config_data = data.get('config')
        
        # 保存到文件
        config_path = os.path.join('configs', f'{config_name}.json')
        with open(config_path, 'w', encoding='utf-8') as f:
            json.dump(config_data, f, ensure_ascii=False, indent=2)
        
        return jsonify({'success': True, 'message': '配置已保存', 'path': config_path})
    except Exception as e:
        return jsonify({'success': False, 'error': str(e)}), 500

@app.route('/api/load-config/<config_name>')
def load_config(config_name):
    """加载配置文件"""
    try:
        config_path = os.path.join('configs', f'{config_name}.json')
        with open(config_path, 'r', encoding='utf-8') as f:
            config_data = json.load(f)
        
        return jsonify({'success': True, 'config': config_data})
    except Exception as e:
        return jsonify({'success': False, 'error': str(e)}), 500

@app.route('/api/list-configs')
def list_configs():
    """列出所有配置文件"""
    try:
        configs_dir = 'configs'
        if not os.path.exists(configs_dir):
            os.makedirs(configs_dir)
        
        configs = []
        for filename in os.listdir(configs_dir):
            if filename.endswith('.json'):
                filepath = os.path.join(configs_dir, filename)
                with open(filepath, 'r', encoding='utf-8') as f:
                    data = json.load(f)
                configs.append({
                    'name': filename[:-5],
                    'actions_count': len(data.get('actions', [])),
                    'modified': datetime.fromtimestamp(os.path.getmtime(filepath)).strftime('%Y-%m-%d %H:%M:%S')
                })
        
        return jsonify({'success': True, 'configs': configs})
    except Exception as e:
        return jsonify({'success': False, 'error': str(e)}), 500

# ==================== WebSocket事件 ====================

@socketio.on('connect')
def handle_connect():
    """客户端连接"""
    print('客户端已连接')
    emit('status', {'message': '已连接到服务器', 'type': 'success'})

@socketio.on('disconnect')
def handle_disconnect():
    """客户端断开"""
    print('客户端已断开')

@socketio.on('start_execution')
def handle_start_execution(data):
    """开始执行自动化任务"""
    global is_running, execution_thread
    
    if is_running:
        emit('status', {'message': '任务正在执行中', 'type': 'warning'})
        return
    
    is_running = True
    actions = data.get('actions', [])
    loop_count = data.get('loop_count', 1)
    comments = data.get('comments', [])
    
    # 在新线程中执行
    execution_thread = threading.Thread(
        target=execute_automation,
        args=(actions, loop_count, comments)
    )
    execution_thread.start()
    
    emit('status', {'message': '开始执行任务', 'type': 'info'})

@socketio.on('stop_execution')
def handle_stop_execution():
    """停止执行"""
    global is_running
    is_running = False
    emit('status', {'message': '任务已停止', 'type': 'warning'})

# ==================== 自动化执行引擎 ====================

def execute_automation(actions, loop_count, comments):
    """执行自动化任务"""
    global is_running
    
    try:
        for loop in range(loop_count):
            if not is_running:
                break
            
            # 每轮执行的变量存储
            variables = {}
            
            socketio.emit('log', {
                'message': f'开始第 {loop + 1}/{loop_count} 轮执行',
                'type': 'info',
                'timestamp': datetime.now().strftime('%H:%M:%S')
            })
            
            for index, action in enumerate(actions):
                if not is_running:
                    break
                
                # 发送当前步骤
                socketio.emit('current_step', {'index': index, 'total': len(actions)})
                
                # 执行动作，传递variables
                execute_action(action, comments, variables)
                
                # 短暂延迟
                time.sleep(0.1)
            
            socketio.emit('log', {
                'message': f'第 {loop + 1} 轮执行完成',
                'type': 'success',
                'timestamp': datetime.now().strftime('%H:%M:%S')
            })
        
        socketio.emit('execution_complete', {'message': '所有任务执行完成'})
        
    except Exception as e:
        socketio.emit('error', {'message': f'执行出错: {str(e)}'})
    finally:
        is_running = False

def execute_action(action, comments, variables=None):
    """执行单个动作"""
    if variables is None:
        variables = {}
    
    action_type = action.get('type')
    config = action.get('config', {})
    x = action.get('x', 0)
    y = action.get('y', 0)
    
    try:
        if action_type == 'click':
            # 点击操作
            socketio.emit('log', {
                'message': f'点击位置: ({x}, {y})',
                'type': 'action',
                'timestamp': datetime.now().strftime('%H:%M:%S')
            })
            pyautogui.click(x, y)
            time.sleep(0.3)  # 点击后延迟0.3秒，确保按钮响应
            
        elif action_type == 'scroll':
            # 滚动操作
            mode = config.get('mode', 'distance')
            if mode == 'bottom':
                socketio.emit('log', {
                    'message': '滚动到底部',
                    'type': 'action',
                    'timestamp': datetime.now().strftime('%H:%M:%S')
                })
                # 模拟滚动到底部
                for _ in range(10):
                    pyautogui.scroll(-500)
                    time.sleep(0.1)
                # 滚动到底部后额外等待2秒
                socketio.emit('log', {
                    'message': '滚动完成，等待2秒...',
                    'type': 'info',
                    'timestamp': datetime.now().strftime('%H:%M:%S')
                })
                time.sleep(2.0)
            else:
                value = config.get('value', 300)
                socketio.emit('log', {
                    'message': f'向下滚动 {value}px',
                    'type': 'action',
                    'timestamp': datetime.now().strftime('%H:%M:%S')
                })
                pyautogui.scroll(-value // 10)
                # 滚动后额外等待2秒
                socketio.emit('log', {
                    'message': '滚动完成，等待2秒...',
                    'type': 'info',
                    'timestamp': datetime.now().strftime('%H:%M:%S')
                })
                time.sleep(2.0)
            
        elif action_type == 'score':
            # 随机打分
            min_score = config.get('min', 85)
            max_score = config.get('max', 95)
            random_score = round(random.uniform(min_score, max_score), 1)
            
            # 处理运算表达式
            formula = config.get('formula', '').strip()
            if formula:
                # 替换变量
                formula_to_eval = formula.replace('{random}', str(random_score))
                for var_name, var_value in variables.items():
                    formula_to_eval = formula_to_eval.replace(f'{{{var_name}}}', str(var_value))
                
                try:
                    # 安全计算表达式
                    score = round(eval(formula_to_eval, {"__builtins__": {}}, {}), 1)
                    socketio.emit('log', {
                        'message': f'计算分数: {formula} = {score}',
                        'type': 'action',
                        'timestamp': datetime.now().strftime('%H:%M:%S')
                    })
                except Exception as e:
                    score = random_score
                    socketio.emit('log', {
                        'message': f'表达式计算失败，使用随机分数: {score}',
                        'type': 'warning',
                        'timestamp': datetime.now().strftime('%H:%M:%S')
                    })
            else:
                score = random_score
                socketio.emit('log', {
                    'message': f'输入分数: {score}',
                    'type': 'action',
                    'timestamp': datetime.now().strftime('%H:%M:%S')
                })
            
            pyautogui.click(x, y)
            time.sleep(0.2)
            pyautogui.hotkey('ctrl', 'a')
            time.sleep(0.1)
            pyautogui.typewrite(str(score), interval=0.1)
            
        elif action_type == 'paste':
            # 粘贴随机评语
            # 优先使用配置中的评语，否则使用全局评语
            action_comments = config.get('comments', '').strip()
            comment_list = [c.strip() for c in action_comments.split('\n') if c.strip()] if action_comments else comments
            
            if comment_list:
                comment = random.choice(comment_list)
                subject = config.get('subject', '默认')
                socketio.emit('log', {
                    'message': f'输入评语 ({subject}): {comment[:20]}...',
                    'type': 'action',
                    'timestamp': datetime.now().strftime('%H:%M:%S')
                })
                
                pyautogui.click(x, y)
                time.sleep(0.2)
                pyperclip.copy(comment)
                pyautogui.hotkey('ctrl', 'v')
            
        elif action_type == 'wait':
            # 等待
            wait_time = config.get('time', 1000) / 1000
            socketio.emit('log', {
                'message': f'等待 {wait_time}秒',
                'type': 'action',
                'timestamp': datetime.now().strftime('%H:%M:%S')
            })
            time.sleep(wait_time)
            
        elif action_type == 'refresh':
            # 刷新页面
            socketio.emit('log', {
                'message': '刷新页面 (Ctrl+R)',
                'type': 'action',
                'timestamp': datetime.now().strftime('%H:%M:%S')
            })
            pyautogui.hotkey('ctrl', 'r')
            
        elif action_type == 'extract':
            # 选取复制
            length = config.get('length', 200)
            mode = config.get('mode', 'text')
            var_name = config.get('variable', 'a')
            
            # 记录选取复制前的剪贴板状态
            old_clipboard = ""
            try:
                old_clipboard = pyperclip.paste()
                if old_clipboard:
                    socketio.emit('log', {
                        'message': f'⚠️ 检测到剪贴板有内容，将清空: {old_clipboard[:30]}...',
                        'type': 'warning',
                        'timestamp': datetime.now().strftime('%H:%M:%S')
                    })
            except:
                pass
            
            # 获取当前屏幕分辨率
            screen_width, screen_height = pyautogui.size()
            
            socketio.emit('log', {
                'message': f'选取复制文本 (配置长度: {length}px，当前屏幕: {screen_width}x{screen_height})',
                'type': 'action',
                'timestamp': datetime.now().strftime('%H:%M:%S')
            })
            
            # 清空剪贴板，防止点击时触发自动粘贴
            pyperclip.copy('')
            time.sleep(0.1)
            
            # 点击起始位置
            pyautogui.click(x, y)
            time.sleep(0.15)  # 增加点击后的延迟
            
            # 按住鼠标左键拖动选择文本
            pyautogui.mouseDown(button='left')  # 明确指定左键
            time.sleep(0.05)  # 短暂延迟确保按下
            pyautogui.moveRel(length, 0, duration=0.3)  # 向右拖动
            time.sleep(0.05)  # 短暂延迟确保移动完成
            pyautogui.mouseUp(button='left')  # 明确指定左键
            time.sleep(0.15)  # 增加释放后的延迟
            
            # 复制选中的文本
            pyautogui.hotkey('ctrl', 'c')
            time.sleep(0.3)  # 增加延迟确保复制完成
            
            # 获取剪贴板内容
            try:
                # 多次尝试获取剪贴板内容，防止冲突
                text = ""
                for attempt in range(3):
                    try:
                        text = pyperclip.paste()
                        if text.strip():  # 如果获取到非空内容就跳出
                            break
                        time.sleep(0.1)
                    except:
                        time.sleep(0.1)
                        continue
                
                if mode == 'score':
                    # 提取数字
                    numbers = re.findall(r'\d+\.?\d*', text)
                    if numbers:
                        value = float(numbers[0])
                        variables[var_name] = value
                        socketio.emit('log', {
                            'message': f'提取分数: {var_name} = {value}',
                            'type': 'success',
                            'timestamp': datetime.now().strftime('%H:%M:%S')
                        })
                    else:
                        socketio.emit('log', {
                            'message': f'未找到数字，文本内容: {text[:20]}',
                            'type': 'warning',
                            'timestamp': datetime.now().strftime('%H:%M:%S')
                        })
                else:
                    # 提取文本
                    variables[var_name] = text.strip()
                    socketio.emit('log', {
                        'message': f'提取文本: {var_name} = {text[:20]}...',
                        'type': 'success',
                        'timestamp': datetime.now().strftime('%H:%M:%S')
                    })
            except Exception as e:
                socketio.emit('log', {
                    'message': f'提取失败: {str(e)}',
                    'type': 'error',
                    'timestamp': datetime.now().strftime('%H:%M:%S')
                })
            
        elif action_type == 'type':
            # 输入文本
            text = config.get('text', '')
            
            # 调试信息：显示当前可用变量
            socketio.emit('log', {
                'message': f'当前可用变量: {dict(variables)}',
                'type': 'info',
                'timestamp': datetime.now().strftime('%H:%M:%S')
            })
            
            # 替换变量
            processed_text = text
            for var_name, var_value in variables.items():
                processed_text = processed_text.replace(f'{{{var_name}}}', str(var_value))
            
            socketio.emit('log', {
                'message': f'输入文本: {processed_text}' + (f' (原文: {text})' if processed_text != text else ''),
                'type': 'action',
                'timestamp': datetime.now().strftime('%H:%M:%S')
            })
            pyautogui.click(x, y)
            time.sleep(0.2)  # 增加点击后延迟
            pyperclip.copy(processed_text)
            time.sleep(0.1)  # 增加复制后延迟
            pyautogui.hotkey('ctrl', 'v')
        
        # 动作间延迟（防止剪贴板冲突）
        time.sleep(0.3)
        
    except Exception as e:
        socketio.emit('log', {
            'message': f'动作执行失败: {str(e)}',
            'type': 'error',
            'timestamp': datetime.now().strftime('%H:%M:%S')
        })

# ==================== 评语库API ====================

@app.route('/api/comments/subjects', methods=['GET'])
def get_comment_subjects():
    """获取所有评语学科列表"""
    try:
        comments_dir = 'comments'
        if not os.path.exists(comments_dir):
            return jsonify({'success': True, 'subjects': []})
        
        subjects = []
        for filename in os.listdir(comments_dir):
            if filename.endswith('.txt'):
                subject_name = filename[:-4]  # 移除.txt扩展名
                subjects.append(subject_name)
        
        # 排序确保一致性
        subjects.sort()
        return jsonify({'success': True, 'subjects': subjects})
    
    except Exception as e:
        return jsonify({'success': False, 'error': str(e)})

@app.route('/api/comments/content/<subject>', methods=['GET'])
def get_comment_content(subject):
    """获取指定学科的评语内容"""
    try:
        comments_dir = 'comments'
        file_path = os.path.join(comments_dir, f'{subject}.txt')
        
        if not os.path.exists(file_path):
            return jsonify({'success': False, 'error': '学科文件不存在'})
        
        with open(file_path, 'r', encoding='utf-8') as f:
            content = f.read().strip()
        
        return jsonify({'success': True, 'content': content})
    
    except Exception as e:
        return jsonify({'success': False, 'error': str(e)})

# ==================== 流程管理API ====================

@app.route('/api/save-flow', methods=['POST'])
def save_flow():
    """保存流程配置到flowconfig文件夹"""
    try:
        data = request.json
        name = data.get('name', 'unnamed')
        config = data.get('config', {})
        
        # 确保flowconfig目录存在
        flowconfig_dir = 'flowconfig'
        os.makedirs(flowconfig_dir, exist_ok=True)
        
        # 保存为JSON文件
        file_path = os.path.join(flowconfig_dir, f'{name}.json')
        with open(file_path, 'w', encoding='utf-8') as f:
            json.dump(config, f, ensure_ascii=False, indent=2)
        
        return jsonify({'success': True, 'message': f'流程已保存到 {file_path}'})
    
    except Exception as e:
        return jsonify({'success': False, 'error': str(e)})

@app.route('/api/list-flows', methods=['GET'])
def list_flows():
    """获取flowconfig文件夹中的所有流程配置"""
    try:
        flowconfig_dir = 'flowconfig'
        if not os.path.exists(flowconfig_dir):
            os.makedirs(flowconfig_dir, exist_ok=True)
            return jsonify({'success': True, 'flows': []})
        
        flows = []
        for filename in os.listdir(flowconfig_dir):
            if filename.endswith('.json'):
                flows.append(filename)
        
        flows.sort()
        return jsonify({'success': True, 'flows': flows})
    
    except Exception as e:
        return jsonify({'success': False, 'error': str(e)})

@app.route('/api/load-flow/<name>', methods=['GET'])
def load_flow(name):
    """从flowconfig文件夹加载指定的流程配置"""
    try:
        flowconfig_dir = 'flowconfig'
        file_path = os.path.join(flowconfig_dir, f'{name}.json')
        
        if not os.path.exists(file_path):
            return jsonify({'success': False, 'error': '流程文件不存在'})
        
        with open(file_path, 'r', encoding='utf-8') as f:
            config = json.load(f)
        
        return jsonify({'success': True, 'config': config})
    
    except Exception as e:
        return jsonify({'success': False, 'error': str(e)})

# ==================== 启动服务 ====================

def open_browser():
    """延迟打开浏览器"""
    time.sleep(1.5)  # 等待服务器启动
    try:
        webbrowser.open('http://localhost:5000')
        print('✅ 浏览器已自动打开')
    except Exception as e:
        print(f'⚠️  自动打开浏览器失败: {e}')
        print('请手动访问: http://localhost:5000')

if __name__ == '__main__':
    print('=' * 60)
    print('屏幕自动化控制工具 - 服务启动中...')
    print('=' * 60)
    print(f'访问地址: http://localhost:5000')
    print(f'屏幕尺寸: {pyautogui.size()}')
    print('按 Ctrl+C 停止服务')
    print('=' * 60)
    
    # 确保目录存在
    for dir_name in ['configs', 'logs', 'screenshots', 'templates', 'static', 'comments']:
        os.makedirs(dir_name, exist_ok=True)
    
    # 在新线程中打开浏览器
    threading.Thread(target=open_browser, daemon=True).start()
    
    # 启动服务器（打包后关闭 debug 模式）
    socketio.run(app, host='0.0.0.0', port=5000, debug=False, allow_unsafe_werkzeug=True)
