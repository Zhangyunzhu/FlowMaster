// 屏幕自动化控制工具 - 前端逻辑
// WebSocket连接
const socket = io();

// 全局状态
let actions = [];
let currentDragType = null;
let activeDragId = null;
let dragOffset = { x: 0, y: 0 };
let screenshotData = null;
let screenshotScale = 1;
let isLogPanelOpen = false;
let screenshots = [];  // 存储多张截图
let currentScreenshotIndex = 0;  // 当前截图索引
let logCount = 0;
let countdownInterval = null;  // 倒计时定时器

// DOM元素
const screenshotImage = document.getElementById('screenshot-image');
const overlayCanvas = document.getElementById('overlay-canvas');
const sequenceList = document.getElementById('sequence-list');
const configModal = document.getElementById('config-modal');
const loadingState = document.getElementById('loading-state');
const coordsDisplay = document.getElementById('coords-display');
const colorDisplay = document.getElementById('color-display');
const logContent = document.getElementById('log-content');
const logPanel = document.getElementById('log-panel');
const connectionStatus = document.getElementById('connection-status');

// ==================== WebSocket事件 ====================
socket.on('connect', () => {
    console.log('已连接到服务器');
    connectionStatus.className = 'status-badge connected';
    connectionStatus.innerHTML = '<i class="fa-solid fa-circle text-green-500"></i> 已连接';
    addLog('已连接到服务器', 'success');
});

socket.on('disconnect', () => {
    console.log('与服务器断开连接');
    connectionStatus.className = 'status-badge disconnected';
    connectionStatus.innerHTML = '<i class="fa-solid fa-circle text-red-500"></i> 已断开';
    addLog('与服务器断开连接', 'error');
});

socket.on('status', (data) => {
    addLog(data.message, data.type);
});

socket.on('log', (data) => {
    const typeIcons = {
        'info': '<i class="fa-solid fa-info-circle text-blue-400"></i>',
        'success': '<i class="fa-solid fa-check-circle text-green-400"></i>',
        'warning': '<i class="fa-solid fa-exclamation-triangle text-yellow-400"></i>',
        'error': '<i class="fa-solid fa-times-circle text-red-400"></i>',
        'action': '<i class="fa-solid fa-bolt text-purple-400"></i>'
    };
    const icon = typeIcons[data.type] || typeIcons['info'];
    addLog(`[${data.timestamp}] ${data.message}`, data.type, icon);
});

socket.on('current_step', (data) => {
    highlightStep(data.index);
});

socket.on('execution_complete', (data) => {
    addLog(data.message, 'success');
    
    // 恢复按钮状态
    const executeBtn = document.getElementById('btn-execute');
    const stopBtn = document.getElementById('btn-stop');
    
    executeBtn.disabled = false;
    executeBtn.innerHTML = '<i class="fa-solid fa-play"></i> 开始执行';
    stopBtn.style.display = 'none';  // 隐藏中断按钮
});

socket.on('error', (data) => {
    addLog(data.message, 'error');
    
    // 恢复按钮状态
    const executeBtn = document.getElementById('btn-execute');
    const stopBtn = document.getElementById('btn-stop');
    
    executeBtn.disabled = false;
    executeBtn.innerHTML = '<i class="fa-solid fa-play"></i> 开始执行';
    stopBtn.style.display = 'none';  // 隐藏中断按钮
});

// ==================== 屏幕捕获 ====================
async function captureScreen(delay = 0) {
    const btn = document.getElementById('btn-capture');
    btn.disabled = true;
    
    if (delay > 0) {
        // 显示倒计时
        for (let i = delay; i > 0; i--) {
            btn.innerHTML = `<i class="fa-solid fa-clock"></i> ${i}秒后截图`;
            await new Promise(resolve => setTimeout(resolve, 1000));
        }
        btn.innerHTML = '<i class="fa-solid fa-camera"></i> 正在截图...';
    } else {
        btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> 捕获中...';
    }
    
    try {
        const url = delay > 0 ? `/api/screenshot?delay=1` : '/api/screenshot';
        const response = await fetch(url);
        const data = await response.json();
        
        if (data.success) {
            // 添加到截图数组
            screenshots.push(data);
            currentScreenshotIndex = screenshots.length - 1;
            
            screenshotData = data;
            screenshotImage.src = data.image;
            screenshotImage.style.display = 'block';
            loadingState.style.display = 'none';
            overlayCanvas.style.display = 'block';
            
            // 设置overlay尺寸
            screenshotImage.onload = () => {
                updateOverlaySize();
                renderAllActionBoxes();
            };
            
            // 更新截图导航按钮状态
            updateScreenshotNavigation();
            
            addLog(`屏幕已捕获 (${data.width}x${data.height}) - 第${screenshots.length}张`, 'success');
        } else {
            addLog('捕获失败: ' + data.error, 'error');
        }
    } catch (error) {
        addLog('捕获失败: ' + error.message, 'error');
    } finally {
        btn.disabled = false;
        btn.innerHTML = '<i class="fa-solid fa-camera"></i> 捕获屏幕';
    }
}

// 延迟截图函数
async function captureScreenWithDelay() {
    const delay = parseInt(document.getElementById('delay-input').value) || 2;
    if (delay > 0) {
        addLog(`${delay}秒后开始截图，请切换到目标窗口`, 'info');
    } else {
        addLog('立即截图', 'info');
    }
    await captureScreen(delay);
}

// 切换到上一张截图
function previousScreenshot() {
    if (currentScreenshotIndex > 0) {
        currentScreenshotIndex--;
        loadScreenshot(currentScreenshotIndex);
    }
}

// 切换到下一张截图
function nextScreenshot() {
    if (currentScreenshotIndex < screenshots.length - 1) {
        currentScreenshotIndex++;
        loadScreenshot(currentScreenshotIndex);
    }
}

// 加载指定索引的截图
function loadScreenshot(index) {
    if (index >= 0 && index < screenshots.length) {
        // 保存当前图标位置
        const existingPositions = {};
        actions.forEach(action => {
            const box = document.getElementById(`box-${action.id}`);
            if (box) {
                existingPositions[action.id] = {
                    left: box.style.left,
                    top: box.style.top,
                    width: box.style.width
                };
            }
        });
        
        screenshotData = screenshots[index];
        screenshotImage.src = screenshotData.image;
        
        screenshotImage.onload = () => {
            // 等待一帧确保图片完全加载和渲染
            requestAnimationFrame(() => {
                updateOverlaySize();
                // 再等待一帧确保缩放比例计算完成
                requestAnimationFrame(() => {
                    // 重新渲染图标但保持位置不变
                    renderAllActionBoxes();
                    // 恢复图标位置
                    actions.forEach(action => {
                        const box = document.getElementById(`box-${action.id}`);
                        if (box && existingPositions[action.id]) {
                            box.style.left = existingPositions[action.id].left;
                            box.style.top = existingPositions[action.id].top;
                            if (existingPositions[action.id].width) {
                                box.style.width = existingPositions[action.id].width;
                            }
                        }
                    });
                });
            });
        };
        
        updateScreenshotNavigation();
        addLog(`切换到第${index + 1}张截图`, 'info');
    }
}

// 更新截图导航按钮状态
function updateScreenshotNavigation() {
    const prevBtn = document.getElementById('btn-prev-screenshot');
    const nextBtn = document.getElementById('btn-next-screenshot');
    const deleteBtn = document.getElementById('btn-delete-screenshot');
    const indicator = document.getElementById('screenshot-indicator');
    
    if (prevBtn && nextBtn && indicator && deleteBtn) {
        if (screenshots.length === 0) {
            // 没有截图时的状态
            prevBtn.disabled = true;
            nextBtn.disabled = true;
            deleteBtn.disabled = true;
            
            // 显示0/0
            indicator.textContent = `0 / 0`;
            
            // 显示导航区域（显示0/X状态）
            const navArea = document.getElementById('screenshot-navigation');
            if (navArea) {
                navArea.style.display = 'flex';
            }
        } else {
            // 有截图时的正常状态
            prevBtn.disabled = currentScreenshotIndex === 0;
            nextBtn.disabled = currentScreenshotIndex === screenshots.length - 1;
            deleteBtn.disabled = false;
            indicator.textContent = `${currentScreenshotIndex + 1} / ${screenshots.length}`;
            
            // 显示导航区域
            const navArea = document.getElementById('screenshot-navigation');
            if (navArea) {
                navArea.style.display = 'flex';
            }
        }
    }
}

// 删除当前截图
function deleteCurrentScreenshot() {
    if (screenshots.length === 0) return;
    
    // 确认删除
    if (!confirm(`确定要删除第${currentScreenshotIndex + 1}张截图吗？`)) {
        return;
    }
    
    // 删除当前截图
    screenshots.splice(currentScreenshotIndex, 1);
    
    // 调整当前索引
    if (currentScreenshotIndex >= screenshots.length && screenshots.length > 0) {
        currentScreenshotIndex = screenshots.length - 1;
    }
    
    // 如果还有截图，加载新的当前截图
    if (screenshots.length > 0) {
        loadScreenshot(currentScreenshotIndex);
        addLog(`已删除截图，当前显示第${currentScreenshotIndex + 1}张`, 'info');
    } else {
        // 没有截图了，显示透明背景和动作图标
        createTransparentBackground();
        
        // 显示导航但更新为0/0
        const navArea = document.getElementById('screenshot-navigation');
        if (navArea) {
            navArea.style.display = 'block';
        }
        
        addLog('已删除最后一张截图，显示虚拟背景', 'info');
    }
    
    updateScreenshotNavigation();
}

// 创建透明背景
function createTransparentBackground() {
    // 创建透明背景的SVG
    const transparentSVG = `
        <svg width="1920" height="1080" xmlns="http://www.w3.org/2000/svg">
            <rect width="100%" height="100%" fill="transparent"/>
            <text x="50%" y="45%" font-family="Arial" font-size="32" fill="#94a3b8" text-anchor="middle" dominant-baseline="middle" opacity="0.5">点击右侧工具箱添加动作</text>
            <text x="50%" y="55%" font-family="Arial" font-size="20" fill="#94a3b8" text-anchor="middle" dominant-baseline="middle" opacity="0.4">或拖拽工具到此区域开始配置流程</text>
        </svg>
    `;
    
    const base64SVG = btoa(unescape(encodeURIComponent(transparentSVG)));
    
    // 设置虚拟背景数据
    screenshotData = {
        width: 1920,
        height: 1080,
        image: `data:image/svg+xml;base64,${base64SVG}`
    };
    
    // 更新截图数组为空但保持一个虚拟背景用于显示
    screenshots = [];
    currentScreenshotIndex = -1; // 表示没有真实截图
    
    // 显示背景
    screenshotImage.src = screenshotData.image;
    screenshotImage.style.display = 'block';
    loadingState.style.display = 'none';
    overlayCanvas.style.display = 'block';
    
    screenshotImage.onload = () => {
        // 等待多帧确保图片完全加载和页面稳定
        requestAnimationFrame(() => {
            requestAnimationFrame(() => {
                updateOverlaySize();
                // 再等待一帧确保缩放比例计算完成
                requestAnimationFrame(() => {
                    renderAllActionBoxes();
                    updateScreenshotNavigation();
                });
            });
        });
    };
}

function refreshScreenshot() {
    // 清空截图缓存
    screenshots = [];
    currentScreenshotIndex = 0;
    screenshotData = null;
    
    // 隐藏截图和导航
    screenshotImage.style.display = 'none';
    screenshotImage.src = '';
    overlayCanvas.style.display = 'none';
    loadingState.style.display = 'flex';
    
    // 隐藏截图导航
    const navArea = document.getElementById('screenshot-navigation');
    if (navArea) {
        navArea.style.display = 'none';
    }
    
    // 清空动作框
    overlayCanvas.innerHTML = '';
    
    // 清空坐标和颜色显示
    const coordsDisplay = document.getElementById('coords-display');
    const colorDisplay = document.getElementById('color-display');
    if (coordsDisplay) coordsDisplay.style.display = 'none';
    if (colorDisplay) colorDisplay.style.display = 'none';
    
    addLog('已清空截图缓存和显示', 'info');
    
    // 不再自动截图，等待用户手动点击截图按钮
}

function updateOverlaySize() {
    const rect = screenshotImage.getBoundingClientRect();
    overlayCanvas.style.width = screenshotImage.width + 'px';
    overlayCanvas.style.height = screenshotImage.height + 'px';
    overlayCanvas.style.left = rect.left + 'px';
    overlayCanvas.style.top = rect.top + 'px';
    
    // 确保screenshotData存在且有有效的width
    if (screenshotData && screenshotData.width > 0 && screenshotImage.width > 0) {
        const newScale = screenshotImage.width / screenshotData.width;
        
        // 检查缩放比例是否合理（避免异常值）
        if (newScale > 0.1 && newScale < 10) {
            screenshotScale = newScale;
            console.log('更新缩放比例:', screenshotScale.toFixed(4), '显示宽度:', screenshotImage.width, '原始宽度:', screenshotData.width);
        } else {
            console.warn('缩放比例异常:', newScale, '保持当前比例:', screenshotScale);
        }
    } else {
        console.warn('screenshotData或图片尺寸无效，无法计算缩放比例');
    }
}

// ==================== 鼠标交互 ====================
screenshotImage.addEventListener('mousemove', (e) => {
    const rect = screenshotImage.getBoundingClientRect();
    const x = Math.round((e.clientX - rect.left) / screenshotScale);
    const y = Math.round((e.clientY - rect.top) / screenshotScale);
    
    coordsDisplay.textContent = `X: ${x}, Y: ${y}`;
    coordsDisplay.style.display = 'block';
    
    // 获取颜色（可选，会增加请求）
    // getPixelColor(x, y);
});

screenshotImage.addEventListener('mouseleave', () => {
    coordsDisplay.style.display = 'none';
    colorDisplay.style.display = 'none';
});

// ==================== 拖拽功能 ====================
function handleToolDragStart(e, type) {
    currentDragType = type;
    e.dataTransfer.effectAllowed = "copy";
}

screenshotImage.addEventListener('dragover', (e) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "copy";
});

screenshotImage.addEventListener('drop', (e) => {
    e.preventDefault();
    if (!currentDragType) return;
    
    const rect = screenshotImage.getBoundingClientRect();
    const x = Math.round((e.clientX - rect.left) / screenshotScale);
    const y = Math.round((e.clientY - rect.top) / screenshotScale);
    
    addAction(currentDragType, x, y);
    addLog(`记录坐标: (${x}, ${y}), 缩放比例: ${screenshotScale.toFixed(3)}`, 'info');
    currentDragType = null;
});

// ==================== 动作管理 ====================
function addAction(type, x, y) {
    const id = Date.now().toString();
    let config = {};
    
    if (type === 'scroll') {
        config = { mode: 'distance', value: 300 };
    } else if (type === 'score') {
        config = { min: 85, max: 95 };
    } else if (type === 'wait') {
        config = { time: 1000 };
    } else if (type === 'type') {
        config = { text: '' };
    } else if (type === 'paste') {
        config = { 
            subject: '默认', 
            comments: '逻辑清晰，回答准确。\n回答完整，理解深刻。\n表达清晰，思路正确。'
        };
    } else if (type === 'extract') {
        config = { 
            length: 200, 
            mode: 'text', 
            variable: 'a' 
        };
    } else if (type === 'hotkey') {
        config = { keys: ['ctrl', 'c'] };
    }
    
    const action = { id, type, x, y, config };
    actions.push(action);
    
    renderActionBox(action);
    renderSequence();
    
    // 自动打开配置
    if (type === 'scroll') {
        openScrollConfig(id);
    } else if (type === 'score') {
        openScoreConfig(id);
    } else if (type === 'wait') {
        openWaitConfig(id);
    } else if (type === 'type') {
        openTypeConfig(id);
    } else if (type === 'paste') {
        openPasteConfig(id);
    } else if (type === 'extract') {
        openExtractConfig(id);
    }
    
    addLog(`已添加动作: ${getActionName(type)}`, 'info');
}

function getActionName(type) {
    const names = {
        'click': '点击位置',
        'scroll': '屏幕滚动',
        'score': '随机打分',
        'paste': '随机评语',
        'wait': '等待时长',
        'refresh': '页面刷新',
        'type': '输入文本',
        'extract': '选取复制'
    };
    return names[type] || type;
}

function renderActionBox(action) {
    const existing = document.getElementById(`box-${action.id}`);
    if (existing) existing.remove();
    
    
    const box = document.createElement('div');
    box.className = 'target-box';
    box.id = `box-${action.id}`;
    
    if (action.type === 'scroll') box.classList.add('scroll-action');
    if (action.type === 'score') box.classList.add('score-action');
    if (action.type === 'paste') box.classList.add('paste-action');
    if (action.type === 'extract') box.classList.add('extract-action');
    if (action.type === 'wait') box.classList.add('wait-action');
    if (action.type === 'refresh') box.classList.add('refresh-action');
    
    const scaledX = action.x * screenshotScale;
    const scaledY = action.y * screenshotScale;
    
    if (action.type === 'scroll') {
        box.style.left = `${scaledX - 70}px`;
        box.style.top = `${scaledY - 18}px`;
    } else if (action.type === 'extract') {
        // 选取复制使用矩形框
        const width = (action.config.length || 200) * screenshotScale;
        const finalLeft = scaledX - 10;
        const finalTop = scaledY - 12;
        
        box.style.left = `${finalLeft}px`;
        box.style.top = `${finalTop}px`;
        box.style.width = `${width}px`;
        box.style.height = '24px';
        
        // 调试日志：记录extract类型的位置计算
        console.log(`Extract渲染: 原始坐标(${action.x}, ${action.y}) → 缩放坐标(${scaledX.toFixed(2)}, ${scaledY.toFixed(2)}) → 最终位置(${finalLeft.toFixed(2)}, ${finalTop.toFixed(2)}) 缩放比例:${screenshotScale.toFixed(4)}`);
    } else if (action.type === 'wait' || action.type === 'refresh') {
        // 等待和刷新动作使用固定大小
        box.style.left = `${scaledX - 40}px`;
        box.style.top = `${scaledY - 18}px`;
        box.style.width = '80px';
        box.style.height = '36px';
    } else {
        box.style.left = `${scaledX - 30}px`;
        box.style.top = `${scaledY - 30}px`;
        box.style.width = '60px';
        box.style.height = '60px';
    }
    
    const icons = {
        'click': '<i class="fa-solid fa-bullseye"></i>',
        'scroll': '<i class="fa-solid fa-arrow-down"></i> 滚动',
        'score': '<i class="fa-solid fa-pen-to-square"></i>',
        'paste': '<i class="fa-solid fa-keyboard"></i>',
        'type': '<i class="fa-solid fa-keyboard"></i>',
        'extract': '<i class="fa-solid fa-scissors"></i>',
        'wait': '<i class="fa-solid fa-clock"></i>',
        'refresh': '<i class="fa-solid fa-rotate-right"></i>'
    };
    
    if (action.type === 'extract') {
        // 选取复制显示变量名、调整手柄和红点
        const varName = action.config.variable || 'a';
        const sequenceNumber = actions.findIndex(a => a.id === action.id) + 1;
        box.innerHTML = `
            <span style="font-size: 11px; font-weight: bold; line-height: 24px; padding-left: 6px; color: #374151;">${varName}</span>
            <div class="center-point" style="position: absolute; top: 50%; left: 0px; transform: translateY(-50%); width: 4px; height: 4px; background: #ff0000; border-radius: 50%; z-index: 25; box-shadow: 0 0 4px rgba(255,0,0,0.6);"></div>
            <div class="end-point" style="position: absolute; top: 50%; right: 0px; transform: translateY(-50%); width: 4px; height: 4px; background: #ff0000; border-radius: 50%; z-index: 25; box-shadow: 0 0 4px rgba(255,0,0,0.6); cursor: ew-resize;"></div>
            <div class="sequence-number" style="position: absolute; top: -4px; right: -4px; width: 12px; height: 12px; background: rgba(239, 68, 68, 0.6); color: white; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: 8px; font-weight: bold; border: 1px solid rgba(255, 255, 255, 0.8); box-shadow: 0 1px 2px rgba(0,0,0,0.2); z-index: 35;">${sequenceNumber}</div>
        `;
    } else {
        // 为所有模块添加亮红色中心点
        // 获取序号
        const sequenceNumber = actions.findIndex(a => a.id === action.id) + 1;
        box.innerHTML = `
            ${icons[action.type] || ''}
            <div class="center-point" style="position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%); width: 4px; height: 4px; background: #ff0000; border-radius: 50%; z-index: 20; box-shadow: 0 0 4px rgba(255,0,0,0.6);"></div>
            <div class="sequence-number" style="position: absolute; top: -4px; right: -4px; width: 12px; height: 12px; background: rgba(239, 68, 68, 0.6); color: white; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: 8px; font-weight: bold; border: 1px solid rgba(255, 255, 255, 0.8); box-shadow: 0 1px 2px rgba(0,0,0,0.2); z-index: 30;">${sequenceNumber}</div>
        `;
    }
    box.style.pointerEvents = 'auto';
    
    // 拖动功能
    box.addEventListener('mousedown', (e) => {
        // 检查是否点击的是调整手柄
        if (e.target.classList.contains('end-point')) {
            return; // 如果是调整手柄，不执行移动逻辑
        }
        
        e.preventDefault();  // 阻止默认行为（如图片拖动）
        e.stopPropagation();  // 阻止事件冒泡
        
        activeDragId = action.id;
        const rect = box.getBoundingClientRect();
        dragOffset.x = e.clientX - rect.left;
        dragOffset.y = e.clientY - rect.top;
        
        // 改变鼠标样式
        document.body.style.cursor = 'move';
        box.style.cursor = 'move';
        
        document.addEventListener('mousemove', onBoxMove);
        document.addEventListener('mouseup', onBoxUp);
    });
    
    // 为选取复制添加结束点的拖动功能
    if (action.type === 'extract') {
        overlayCanvas.appendChild(box);
        
        // 立即查找结束点并绑定事件
        const endPoint = box.querySelector('.end-point');
        console.log('查找结束点:', endPoint);
        
        if (endPoint) {
            console.log('成功找到结束点，绑定事件');
            
            // 添加悬停效果
            endPoint.onmouseenter = () => {
                endPoint.style.background = '#dc2626';
                endPoint.style.transform = 'translateY(-50%) scale(1.2)';
                console.log('鼠标进入结束点');
            };
            
            endPoint.onmouseleave = () => {
                endPoint.style.background = '#ff0000';
                endPoint.style.transform = 'translateY(-50%) scale(1)';
                console.log('鼠标离开结束点');
            };
            
            // 结束点的拖拽事件
            endPoint.onmousedown = (e) => {
                console.log('结束点被点击，开始拖拽');
                e.preventDefault();
                e.stopPropagation();
                
                const startX = e.clientX;
                const startWidth = parseInt(box.style.width) || 200;
                let isResizing = true;
                
                const onResize = (e) => {
                    if (!isResizing) return;
                    
                    const deltaX = e.clientX - startX;
                    const newDisplayWidth = Math.max(20, Math.min(800, startWidth + deltaX));
                    
                    // 计算实际长度（未缩放的像素值）
                    const actualLength = Math.round(newDisplayWidth / screenshotScale);
                    
                    // 强制更新DOM元素的显示宽度
                    box.style.setProperty('width', `${newDisplayWidth}px`, 'important');
                    
                    // 强制重绘，确保结束点位置更新
                    const handle = box.querySelector('.end-point');
                    if (handle) {
                        handle.style.right = '0px'; // 重新设置位置
                    }
                    
                    // 强制浏览器重绘
                    box.offsetHeight;
                    
                    // 更新配置中的长度
                    action.config.length = actualLength;
                    
                    // 详细调试信息
                    const computedStyle = window.getComputedStyle(box);
                    const actualWidth = computedStyle.width;
                    
                    console.log('显示宽度:', newDisplayWidth, 'px', 
                               '实际长度:', actualLength, 'px', 
                               '缩放比例:', screenshotScale.toFixed(3),
                               '计算样式宽度:', actualWidth,
                               'box.style.width:', box.style.width);
                };
                
                const onResizeEnd = () => {
                    console.log('调整结束');
                    isResizing = false;
                    document.removeEventListener('mousemove', onResize);
                    document.removeEventListener('mouseup', onResizeEnd);
                    document.body.style.cursor = '';
                    
                    // 最终更新序列
                    renderSequence();
                };
                
                document.body.style.cursor = 'ew-resize';
                document.addEventListener('mousemove', onResize);
                document.addEventListener('mouseup', onResizeEnd);
                
                return false;
            };
        } else {
            console.error('未找到结束点元素');
        }
        
        return; // 提前返回，避免重复添加到DOM
    }
    
    overlayCanvas.appendChild(box);
}

function onBoxMove(e) {
    if (!activeDragId) return;
    
    const overlayRect = overlayCanvas.getBoundingClientRect();
    const imgRect = screenshotImage.getBoundingClientRect();
    
    // 计算相对于图片的坐标
    let newX = (e.clientX - imgRect.left - dragOffset.x) / screenshotScale;
    let newY = (e.clientY - imgRect.top - dragOffset.y) / screenshotScale;
    
    // 边界限制：确保按钮不会移出截图范围
    const maxX = screenshotData.width - 60;
    const maxY = screenshotData.height - 60;
    newX = Math.max(30, Math.min(newX + 30, maxX));
    newY = Math.max(30, Math.min(newY + 30, maxY));
    
    const action = actions.find(a => a.id === activeDragId);
    if (action) {
        action.x = Math.round(newX);
        action.y = Math.round(newY);
        
        const box = document.getElementById(`box-${activeDragId}`);
        if (box) {
            if (action.type === 'extract') {
                // 选取复制的特殊处理 - 与renderActionBox保持一致
                const scaledX = newX * screenshotScale;
                const scaledY = newY * screenshotScale;
                box.style.left = `${scaledX - 10}px`;
                box.style.top = `${scaledY - 12}px`;
            } else if (action.type === 'scroll') {
                const scaledX = (newX - 70) * screenshotScale;
                const scaledY = (newY - 18) * screenshotScale;
                box.style.left = `${scaledX}px`;
                box.style.top = `${scaledY}px`;
            } else if (action.type === 'wait' || action.type === 'refresh') {
                const scaledX = (newX - 40) * screenshotScale;
                const scaledY = (newY - 18) * screenshotScale;
                box.style.left = `${scaledX}px`;
                box.style.top = `${scaledY}px`;
            } else {
                const scaledX = (newX - 30) * screenshotScale;
                const scaledY = (newY - 30) * screenshotScale;
                box.style.left = `${scaledX}px`;
                box.style.top = `${scaledY}px`;
            }
        }
    }
}

function onBoxUp() {
    activeDragId = null;
    
    // 恢复鼠标样式
    document.body.style.cursor = '';
    
    document.removeEventListener('mousemove', onBoxMove);
    document.removeEventListener('mouseup', onBoxUp);
    renderSequence();
}

function renderAllActionBoxes() {
    // 保存现有动作框的位置
    const existingPositions = {};
    actions.forEach(action => {
        const existingBox = document.getElementById(`box-${action.id}`);
        if (existingBox) {
            existingPositions[action.id] = {
                left: existingBox.style.left,
                top: existingBox.style.top,
                width: existingBox.style.width
            };
        }
    });
    
    overlayCanvas.innerHTML = '';
    actions.forEach(action => {
        renderActionBox(action);
        
        // 恢复保存的位置
        if (existingPositions[action.id]) {
            const box = document.getElementById(`box-${action.id}`);
            if (box) {
                box.style.left = existingPositions[action.id].left;
                box.style.top = existingPositions[action.id].top;
                if (existingPositions[action.id].width) {
                    box.style.width = existingPositions[action.id].width;
                }
            }
        }
    });
}

// ==================== 序列列表 ====================
// 更新所有图标的序号角标
function updateAllSequenceNumbers() {
    actions.forEach((action, index) => {
        const box = document.getElementById(`box-${action.id}`);
        if (box) {
            const sequenceNumberElement = box.querySelector('.sequence-number');
            if (sequenceNumberElement) {
                sequenceNumberElement.textContent = index + 1;
            }
        }
    });
}

function renderSequence() {
    sequenceList.innerHTML = '';
    if (actions.length === 0) {
        sequenceList.innerHTML = `<div class="text-center text-gray-400 text-xs py-6 border-2 border-solid border-gray-200 rounded-lg">暂无步骤<br>请从上方拖拽工具到屏幕截图上</div>`;
        return;
    }
    
    // 更新所有图标的序号角标
    updateAllSequenceNumbers();
    
    actions.forEach((action, index) => {
        const div = document.createElement('div');
        div.className = "group bg-white p-2 rounded border border-gray-200 hover:border-indigo-400 transition-colors flex items-center justify-between cursor-move sequence-item";
        div.id = `sequence-item-${action.id}`;
        div.draggable = true;
        div.onclick = () => openConfig(action.type, action.id);
        
        // 添加拖拽事件
        div.addEventListener('dragstart', (e) => {
            e.dataTransfer.setData('text/plain', index.toString());
            div.classList.add('dragging');
        });
        
        div.addEventListener('dragend', (e) => {
            div.classList.remove('dragging');
            // 清除所有拖拽悬停效果
            document.querySelectorAll('.sequence-item').forEach(item => {
                item.classList.remove('drag-over');
            });
        });
        
        div.addEventListener('dragover', (e) => {
            e.preventDefault();
            div.classList.add('drag-over');
        });
        
        div.addEventListener('dragleave', (e) => {
            div.classList.remove('drag-over');
        });
        
        div.addEventListener('drop', (e) => {
            e.preventDefault();
            div.classList.remove('drag-over');
            const draggedIndex = parseInt(e.dataTransfer.getData('text/plain'));
            const targetIndex = index;
            
            if (draggedIndex !== targetIndex) {
                // 重新排序数组
                const draggedItem = actions[draggedIndex];
                actions.splice(draggedIndex, 1);
                actions.splice(targetIndex, 0, draggedItem);
                renderSequence();
                addLog('已调整执行顺序', 'info');
            }
        });
        
        // 添加悬浮高亮功能
        div.addEventListener('mouseenter', () => {
            const targetBox = document.getElementById(`box-${action.id}`);
            if (targetBox) {
                targetBox.classList.add('highlight');
            }
        });
        
        div.addEventListener('mouseleave', () => {
            const targetBox = document.getElementById(`box-${action.id}`);
            if (targetBox) {
                targetBox.classList.remove('highlight');
            }
        });
        
        // 添加点击高亮功能
        div.addEventListener('click', (e) => {
            e.stopPropagation();
            highlightActionBox(action.id);
        });
        div.dataset.index = index;
        
        let descHTML = "";
        if (action.type === 'click') {
            descHTML = `点击 <span class="text-gray-400 text-xs">(${action.x}, ${action.y})</span>`;
        } else if (action.type === 'scroll') {
            const val = action.config.mode === 'bottom' ? '底部' : `${action.config.value}px`;
            descHTML = `向下滚动: <span class="editable-param" onclick="openScrollConfig('${action.id}')">${val}</span>`;
        } else if (action.type === 'score') {
            descHTML = `随机打分: <span class="editable-param" onclick="openScoreConfig('${action.id}')">${action.config.min} - ${action.config.max}</span>`;
        } else if (action.type === 'paste') {
            const subject = action.config.subject || '默认';
            descHTML = `随机评语: <span class="editable-param" onclick="openPasteConfig('${action.id}')">${subject}</span>`;
        } else if (action.type === 'wait') {
            descHTML = `等待 <span class="editable-param" onclick="openWaitConfig('${action.id}')">${action.config.time}ms</span>`;
        } else if (action.type === 'refresh') {
            descHTML = `刷新页面`;
        } else if (action.type === 'type') {
            const text = action.config.text || '(未设置)';
            descHTML = `输入: <span class="editable-param" onclick="openTypeConfig('${action.id}')">${text.substring(0, 20)}...</span>`;
        } else if (action.type === 'extract') {
            const varName = action.config.variable || 'a';
            const mode = action.config.mode === 'score' ? '分数' : '文本';
            const length = action.config.length || 200;
            const displayLength = Math.round(length * screenshotScale);
            descHTML = `选取复制 → <span class="editable-param" onclick="openExtractConfig('${action.id}')">${varName}</span> (${mode}) <span class="text-xs text-gray-500">[${displayLength}px]</span>`;
        }
        
        div.innerHTML = `
            <div class="flex items-center gap-2 flex-1">
                <span class="bg-indigo-100 text-indigo-700 min-w-[24px] h-6 rounded flex items-center justify-center text-xs font-bold">${index + 1}</span>
                <div class="font-medium text-gray-700 text-xs">${descHTML}</div>
            </div>
            <div class="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                <button onclick="deleteAction(${index})" class="text-gray-400 hover:text-red-600 p-1 text-sm">
                    <i class="fa-solid fa-trash"></i>
                </button>
            </div>
        `;
        
        sequenceList.appendChild(div);
    });
}

function deleteAction(index) {
    const id = actions[index].id;
    const box = document.getElementById(`box-${id}`);
    if (box) box.remove();
    actions.splice(index, 1);
    renderSequence();
    addLog('已删除动作', 'info');
}

function clearSequence() {
    if (confirm('确定要清空所有动作吗？')) {
        actions = [];
        overlayCanvas.innerHTML = '';
        renderSequence();
        addLog('已清空所有动作', 'info');
    }
}

function highlightStep(index) {
    const items = sequenceList.children;
    for (let item of items) {
        item.classList.remove('ring-2', 'ring-indigo-500');
    }
    if (items[index]) {
        items[index].classList.add('ring-2', 'ring-indigo-500');
        items[index].scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
}

// 高亮对应的动作框
function highlightActionBox(actionId) {
    // 清除所有高亮
    document.querySelectorAll('.target-box').forEach(box => {
        box.classList.remove('highlighted');
        box.style.boxShadow = '';
        box.style.transform = '';
    });
    
    // 清除序列列表高亮
    document.querySelectorAll('#sequence-list > div').forEach(item => {
        item.classList.remove('ring-2', 'ring-indigo-500', 'bg-indigo-50');
    });
    
    // 高亮对应的动作框
    const targetBox = document.getElementById(`box-${actionId}`);
    if (targetBox) {
        targetBox.classList.add('highlighted');
        targetBox.style.boxShadow = '0 0 20px rgba(59, 130, 246, 0.8), 0 0 40px rgba(59, 130, 246, 0.4)';
        targetBox.style.transition = 'all 0.3s ease';
        
        // 3秒后移除高亮
        setTimeout(() => {
            if (targetBox) {
                targetBox.classList.remove('highlighted');
                targetBox.style.boxShadow = '';
            }
        }, 3000);
    }
    
    // 高亮对应的序列项
    const sequenceItem = document.getElementById(`sequence-item-${actionId}`);
    if (sequenceItem) {
        sequenceItem.classList.add('ring-2', 'ring-indigo-500', 'bg-indigo-50');
        sequenceItem.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        
        // 3秒后移除高亮
        setTimeout(() => {
            if (sequenceItem) {
                sequenceItem.classList.remove('ring-2', 'ring-indigo-500', 'bg-indigo-50');
            }
        }, 3000);
    }
}

// ==================== 配置对话框 ====================
function closeModal() {
    configModal.close();
}

function openScrollConfig(id) {
    const action = actions.find(a => a.id === id);
    const content = document.getElementById('modal-content');
    const isBottom = action.config.mode === 'bottom';
    
    content.innerHTML = `
        <div class="space-y-4">
            <div>
                <label class="block text-sm font-medium text-gray-700 mb-2">滚动模式</label>
                <div class="grid grid-cols-2 gap-2">
                    <label class="cursor-pointer">
                        <input type="radio" name="scrollMode" value="distance" class="peer sr-only" ${!isBottom ? 'checked' : ''} onchange="toggleScrollInputs()">
                        <div class="text-center py-2 border-2 rounded-lg peer-checked:bg-indigo-50 peer-checked:border-indigo-500 peer-checked:text-indigo-700 text-sm font-medium">
                            定距滚动
                        </div>
                    </label>
                    <label class="cursor-pointer">
                        <input type="radio" name="scrollMode" value="bottom" class="peer sr-only" ${isBottom ? 'checked' : ''} onchange="toggleScrollInputs()">
                        <div class="text-center py-2 border-2 rounded-lg peer-checked:bg-indigo-50 peer-checked:border-indigo-500 peer-checked:text-indigo-700 text-sm font-medium">
                            滚动到底部
                        </div>
                    </label>
                </div>
            </div>
            <div id="scroll-distance-input" class="${isBottom ? 'hidden' : ''}">
                <label class="block text-sm font-medium text-gray-700 mb-1">距离 (px)</label>
                <input type="number" id="conf-val" value="${action.config.value || 300}" class="w-full border border-gray-300 rounded-lg p-2 text-sm">
            </div>
        </div>
    `;
    
    document.getElementById('modal-confirm-btn').onclick = () => {
        const mode = document.querySelector('input[name="scrollMode"]:checked').value;
        const val = document.getElementById('conf-val').value;
        action.config.mode = mode;
        action.config.value = parseInt(val) || 300;
        renderSequence();
        closeModal();
    };
    configModal.showModal();
}

window.toggleScrollInputs = function() {
    const mode = document.querySelector('input[name="scrollMode"]:checked').value;
    const div = document.getElementById('scroll-distance-input');
    if (mode === 'bottom') div.classList.add('hidden');
    else div.classList.remove('hidden');
}

function openScoreConfig(id) {
    const action = actions.find(a => a.id === id);
    const content = document.getElementById('modal-content');
    
    content.innerHTML = `
        <div class="space-y-4">
            <div>
                <label class="block text-sm font-medium text-gray-700 mb-3">分数范围设置</label>
                <div class="flex items-center gap-3">
                    <div class="flex-1">
                        <label class="text-xs text-gray-500 mb-1 block">最低分</label>
                        <input type="number" id="conf-min" value="${action.config.min}" class="w-full border border-gray-300 rounded-lg p-2 text-sm text-center" step="0.1">
                    </div>
                    <span class="text-gray-400 text-xl">-</span>
                    <div class="flex-1">
                        <label class="text-xs text-gray-500 mb-1 block">最高分</label>
                        <input type="number" id="conf-max" value="${action.config.max}" class="w-full border border-gray-300 rounded-lg p-2 text-sm text-center" step="0.1">
                    </div>
                </div>
            </div>
            <div class="border-t pt-3">
                <label class="block text-sm font-medium text-gray-700 mb-1">运算表达式（可选）</label>
                <input type="text" id="conf-formula" value="${action.config.formula || ''}" class="w-full border border-gray-300 rounded-lg p-2 text-sm" placeholder="例如: {extracted_score} + {random}">
                <p class="text-xs text-gray-500 mt-2">
                    使用 {变量名} 引用提取的变量，{random} 代表随机分数<br>
                    例如: {extracted_score} + {random} 表示提取的分数加上随机分数
                </p>
            </div>
        </div>
    `;
    
    document.getElementById('modal-confirm-btn').onclick = () => {
        const min = parseFloat(document.getElementById('conf-min').value) || 0;
        const max = parseFloat(document.getElementById('conf-max').value) || 100;
        action.config.min = Math.min(min, max);
        action.config.max = Math.max(min, max);
        action.config.formula = document.getElementById('conf-formula').value.trim();
        renderSequence();
        closeModal();
    };
    configModal.showModal();
}

function openWaitConfig(id) {
    const action = actions.find(a => a.id === id);
    const content = document.getElementById('modal-content');
    
    const currentTime = action.config.time || 1000;
    const currentSeconds = (currentTime / 1000).toFixed(1);
    
    content.innerHTML = `
        <div class="space-y-4">
            <div>
                <label class="block text-sm font-medium text-gray-700 mb-2">延迟时长</label>
                <div class="grid grid-cols-2 gap-3">
                    <div>
                        <label class="block text-xs text-gray-500 mb-1">秒数</label>
                        <input type="number" id="conf-seconds" value="${currentSeconds}" class="w-full border border-gray-300 rounded-lg p-2 text-sm" step="0.1" min="0.1" max="60">
                    </div>
                    <div>
                        <label class="block text-xs text-gray-500 mb-1">毫秒</label>
                        <input type="number" id="conf-time" value="${currentTime}" class="w-full border border-gray-300 rounded-lg p-2 text-sm" step="100" min="100" max="60000">
                    </div>
                </div>
                <p class="text-xs text-gray-500 mt-2">可以输入秒数或毫秒数，两者会自动同步</p>
            </div>
            
            <div class="bg-gray-50 p-3 rounded-lg">
                <h4 class="text-xs font-semibold text-gray-700 mb-2">常用延迟时间：</h4>
                <div class="grid grid-cols-3 gap-2">
                    <button type="button" onclick="setWaitTime(500)" class="px-2 py-1 bg-blue-100 text-blue-700 rounded text-xs hover:bg-blue-200 transition-colors">0.5秒</button>
                    <button type="button" onclick="setWaitTime(1000)" class="px-2 py-1 bg-blue-100 text-blue-700 rounded text-xs hover:bg-blue-200 transition-colors">1秒</button>
                    <button type="button" onclick="setWaitTime(2000)" class="px-2 py-1 bg-blue-100 text-blue-700 rounded text-xs hover:bg-blue-200 transition-colors">2秒</button>
                    <button type="button" onclick="setWaitTime(3000)" class="px-2 py-1 bg-blue-100 text-blue-700 rounded text-xs hover:bg-blue-200 transition-colors">3秒</button>
                    <button type="button" onclick="setWaitTime(5000)" class="px-2 py-1 bg-blue-100 text-blue-700 rounded text-xs hover:bg-blue-200 transition-colors">5秒</button>
                    <button type="button" onclick="setWaitTime(10000)" class="px-2 py-1 bg-blue-100 text-blue-700 rounded text-xs hover:bg-blue-200 transition-colors">10秒</button>
                </div>
            </div>
            
            <div class="bg-yellow-50 p-3 rounded-lg">
                <h4 class="text-xs font-semibold text-yellow-800 mb-1">💡 使用建议：</h4>
                <div class="text-xs text-yellow-700 space-y-1">
                    <div>• 页面加载：建议2-3秒</div>
                    <div>• 滚动完成：建议1-2秒</div>
                    <div>• 动画效果：建议0.5-1秒</div>
                    <div>• 网络请求：建议3-5秒</div>
                </div>
            </div>
        </div>
    `;
    
    // 添加输入框同步事件
    setTimeout(() => {
        const secondsInput = document.getElementById('conf-seconds');
        const timeInput = document.getElementById('conf-time');
        
        if (secondsInput && timeInput) {
            secondsInput.addEventListener('input', () => {
                const seconds = parseFloat(secondsInput.value) || 0;
                timeInput.value = Math.round(seconds * 1000);
            });
            
            timeInput.addEventListener('input', () => {
                const time = parseInt(timeInput.value) || 0;
                secondsInput.value = (time / 1000).toFixed(1);
            });
        }
    }, 100);
    
    document.getElementById('modal-confirm-btn').onclick = () => {
        const time = parseInt(document.getElementById('conf-time').value) || 1000;
        action.config.time = time;
        renderSequence();
        closeModal();
    };
    configModal.showModal();
}

async function openPasteConfig(id) {
    const action = actions.find(a => a.id === id);
    const content = document.getElementById('modal-content');
    
    // 加载可用学科列表
    let subjectOptions = '<option value="默认">默认</option>';
    try {
        const response = await fetch('/api/comments/subjects');
        const data = await response.json();
        if (data.success && data.subjects.length > 0) {
            data.subjects.forEach(subject => {
                const selected = action.config.subject === subject ? 'selected' : '';
                subjectOptions += `<option value="${subject}" ${selected}>${subject}</option>`;
            });
        }
    } catch (error) {
        console.error('加载学科列表失败:', error);
    }
    
    content.innerHTML = `
        <div class="space-y-4">
            <div>
                <label class="block text-sm font-medium text-gray-700 mb-2">选择评语学科</label>
                <select id="conf-paste-subject" class="w-full border border-gray-300 rounded-lg p-2 text-sm focus:ring-2 focus:ring-indigo-500">
                    ${subjectOptions}
                </select>
            </div>
            <div>
                <label class="block text-sm font-medium text-gray-700 mb-2">评语内容</label>
                <textarea id="conf-paste-comments" rows="8" class="w-full border border-gray-300 rounded-lg p-3 text-sm focus:ring-2 focus:ring-indigo-500 resize-none" placeholder="每行输入一条评语...">${action.config.comments || ''}</textarea>
                <p class="text-xs text-gray-500 mt-1">每行一条评语，执行时将随机选取一条使用</p>
            </div>
        </div>
    `;
    
    // 学科切换时加载对应评语
    const subjectSelect = document.getElementById('conf-paste-subject');
    const commentsTextarea = document.getElementById('conf-paste-comments');
    
    subjectSelect.addEventListener('change', async () => {
        const selectedSubject = subjectSelect.value;
        if (selectedSubject === '默认') {
            commentsTextarea.value = '逻辑清晰，回答准确。\n回答完整，理解深刻。\n表达清晰，思路正确。';
        } else {
            try {
                const response = await fetch(`/api/comments/content/${encodeURIComponent(selectedSubject)}`);
                const data = await response.json();
                if (data.success) {
                    commentsTextarea.value = data.content;
                }
            } catch (error) {
                console.error('加载评语内容失败:', error);
            }
        }
    });
    
    document.getElementById('modal-confirm-btn').onclick = () => {
        action.config.subject = document.getElementById('conf-paste-subject').value;
        action.config.comments = document.getElementById('conf-paste-comments').value.trim();
        renderSequence();
        closeModal();
    };
    configModal.showModal();
}

// 快速设置等待时间
function setWaitTime(milliseconds) {
    const timeInput = document.getElementById('conf-time');
    const secondsInput = document.getElementById('conf-seconds');
    
    if (timeInput && secondsInput) {
        timeInput.value = milliseconds;
        secondsInput.value = (milliseconds / 1000).toFixed(1);
    }
}

function openTypeConfig(id) {
    const action = actions.find(a => a.id === id);
    const content = document.getElementById('modal-content');
    
    // 获取所有可用的变量
    const extractActions = actions.filter(a => a.type === 'extract');
    const availableVars = extractActions.map(a => a.config.variable || 'a');
    
    let variableButtons = '';
    if (availableVars.length > 0) {
        variableButtons = availableVars.map(varName => 
            `<button type="button" onclick="insertVariable('${varName}')" class="px-2 py-1 bg-blue-100 text-blue-700 rounded text-xs hover:bg-blue-200 transition-colors">{${varName}}</button>`
        ).join(' ');
    }
    
    content.innerHTML = `
        <div class="space-y-3">
            <div>
                <label class="block text-sm font-medium text-gray-700 mb-1">输入文本</label>
                <textarea id="conf-text" class="w-full border border-gray-300 rounded-lg p-2 text-sm h-24" placeholder="输入要填写的文本，可以使用 {变量名} 引用复制的内容...">${action.config.text || ''}</textarea>
            </div>
            
            ${availableVars.length > 0 ? `
            <div class="border-t pt-3">
                <label class="block text-sm font-medium text-gray-700 mb-2">可用变量（点击插入）</label>
                <div class="flex flex-wrap gap-2">
                    ${variableButtons}
                </div>
                <p class="text-xs text-gray-500 mt-2">
                    点击变量按钮可以快速插入到文本中，也可以手动输入 {变量名} 格式
                </p>
            </div>
            ` : `
            <div class="border-t pt-3">
                <p class="text-xs text-gray-500">
                    💡 提示：先添加"选取复制"操作来创建变量，然后就可以在这里引用了
                </p>
            </div>
            `}
            
            <div class="bg-gray-50 p-3 rounded-lg">
                <h4 class="text-xs font-semibold text-gray-700 mb-2">使用示例：</h4>
                <div class="text-xs text-gray-600 space-y-1">
                    <div>• 直接文本：<code class="bg-white px-1 rounded">总分是85分</code></div>
                    <div>• 引用变量：<code class="bg-white px-1 rounded">总分是{extracted_score}分</code></div>
                    <div>• 混合使用：<code class="bg-white px-1 rounded">客观题{obj_score}分，主观题{subj_score}分</code></div>
                </div>
            </div>
        </div>
    `;
    
    document.getElementById('modal-confirm-btn').onclick = () => {
        const text = document.getElementById('conf-text').value;
        action.config.text = text;
        renderSequence();
        closeModal();
    };
    configModal.showModal();
}

// 插入变量到文本框
function insertVariable(varName) {
    const textArea = document.getElementById('conf-text');
    if (textArea) {
        const cursorPos = textArea.selectionStart;
        const textBefore = textArea.value.substring(0, cursorPos);
        const textAfter = textArea.value.substring(textArea.selectionEnd);
        const variableText = `{${varName}}`;
        
        textArea.value = textBefore + variableText + textAfter;
        textArea.focus();
        textArea.setSelectionRange(cursorPos + variableText.length, cursorPos + variableText.length);
    }
}

function openExtractConfig(id) {
    const action = actions.find(a => a.id === id);
    const content = document.getElementById('modal-content');
    
    // 计算界面显示长度（用于用户理解）
    const displayLength = Math.round((action.config.length || 200) * screenshotScale);
    
    content.innerHTML = `
        <div class="space-y-3">
            <div>
                <label class="block text-sm font-medium text-gray-700 mb-1">选取长度（在原始分辨率下）</label>
                <input type="number" id="conf-extract-length" value="${action.config.length || 200}" min="50" max="2000" class="w-full border border-gray-300 rounded-lg p-2 text-sm" placeholder="200">
                <div class="bg-blue-50 border border-blue-200 rounded p-2 mt-1">
                    <p class="text-xs text-blue-700 mb-1">
                        <i class="fa-solid fa-info-circle"></i> <strong>重要说明：</strong>
                    </p>
                    <p class="text-xs text-blue-600">
                        • 配置值 <strong>${action.config.length || 200}px</strong> 是在原始分辨率下的长度<br>
                        • 当前缩放比例: <strong>${(screenshotScale * 100).toFixed(1)}%</strong>，界面显示长度约: <strong class="text-blue-700">${displayLength}px</strong><br>
                        • 执行时鼠标会在<strong>实际屏幕</strong>上移动 <strong class="text-red-600">${action.config.length || 200}px</strong>，可能比界面红框长
                    </p>
                </div>
                <p class="text-xs text-orange-600 mt-2 font-medium">
                    ⭐ 推荐：直接拖拽界面上红框右侧的红点来调整长度，所见即所得！
                </p>
            </div>
            <div>
                <label class="block text-sm font-medium text-gray-700 mb-1">提取模式</label>
                <select id="conf-extract-mode" class="w-full border border-gray-300 rounded-lg p-2 text-sm">
                    <option value="text" ${(action.config.mode === 'text' || !action.config.mode) ? 'selected' : ''}>提取文本</option>
                    <option value="score" ${action.config.mode === 'score' ? 'selected' : ''}>提取分数</option>
                </select>
                <p class="text-xs text-gray-500 mt-1">分数模式会自动识别数字，文本模式保留所有内容</p>
            </div>
            <div>
                <label class="block text-sm font-medium text-gray-700 mb-1">变量名称</label>
                <input type="text" id="conf-extract-var" value="${action.config.variable || 'a'}" class="w-full border border-gray-300 rounded-lg p-2 text-sm" placeholder="a">
                <p class="text-xs text-gray-500 mt-1">提取的内容将保存到此变量，可在随机打分中使用</p>
            </div>
        </div>
    `;
    
    document.getElementById('modal-confirm-btn').onclick = () => {
        action.config.length = parseInt(document.getElementById('conf-extract-length').value) || 200;
        action.config.mode = document.getElementById('conf-extract-mode').value;
        action.config.variable = document.getElementById('conf-extract-var').value || 'a';
        renderSequence();
        closeModal();
    };
    configModal.showModal();
}

// ==================== 评语库管理 ====================
// 评语库已移至每个paste动作的配置中

// ==================== 执行控制 ====================
function startExecution() {
    if (actions.length === 0) {
        alert('请先添加至少一个动作！');
        return;
    }
    
    const loopCount = parseInt(document.getElementById('loop-count').value) || 1;
    const executionDelay = parseInt(document.getElementById('execution-delay').value) || 1;
    
    // 更新按钮状态
    const executeBtn = document.getElementById('btn-execute');
    const stopBtn = document.getElementById('btn-stop');
    
    executeBtn.disabled = true;
    executeBtn.innerHTML = '<i class="fa-solid fa-hourglass-start"></i> 准备执行...';
    stopBtn.style.display = 'block';  // 显示中断按钮
    
    if (executionDelay > 0) {
        addLog(`${executionDelay}秒后开始执行...`, 'info');
        
        // 显示倒计时
        let countdown = executionDelay;
        countdownInterval = setInterval(() => {
            executeBtn.innerHTML = `<i class="fa-solid fa-hourglass-start"></i> ${countdown}秒后执行...`;
            countdown--;
            
            if (countdown < 0) {
                clearInterval(countdownInterval);
                executeBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> 执行中...';
                
                socket.emit('start_execution', {
                    actions: actions,
                    loop_count: loopCount
                });
                
                // 不再自动打开日志面板，用户可以手动打开
                // if (!isLogPanelOpen) {
                //     toggleLogPanel();
                // }
                
                addLog('任务开始执行，点击"中断执行"可随时停止', 'info');
            }
        }, 1000);
    } else {
        // 立即执行
        executeBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> 执行中...';
        
        socket.emit('start_execution', {
            actions: actions,
            loop_count: loopCount
        });
        
        addLog('任务开始执行，点击"中断执行"可随时停止', 'info');
    }
}

function stopExecution() {
    socket.emit('stop_execution');
    
    // 清除倒计时定时器
    if (countdownInterval) {
        clearInterval(countdownInterval);
        countdownInterval = null;
    }
    
    // 更新按钮状态
    const executeBtn = document.getElementById('btn-execute');
    const stopBtn = document.getElementById('btn-stop');
    
    executeBtn.disabled = false;
    executeBtn.innerHTML = '<i class="fa-solid fa-play"></i> 开始执行';
    stopBtn.style.display = 'none';  // 隐藏中断按钮
    
    addLog('用户手动中断执行', 'warning');
}

// ==================== 模板管理 ====================
function saveTemplate() {
    const name = prompt('请输入流程名称:', 'my_flow');
    if (!name) return;
    
    const data = {
        name: name,
        config: {
            actions: actions,
            loop_count: document.getElementById('loop-count').value,
            screenshots: screenshots,  // 保存所有截图
            currentScreenshotIndex: currentScreenshotIndex  // 保存当前截图索引
        }
    };
    
    fetch('/api/save-flow', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data)
    })
    .then(res => res.json())
    .then(data => {
        if (data.success) {
            addLog(`流程已保存: ${name} (包含${screenshots.length}张截图)`, 'success');
            alert(`流程已保存到 flowconfig/${name}.json\n包含${screenshots.length}张截图`);
        } else {
            addLog('保存失败: ' + data.error, 'error');
            alert('保存失败: ' + data.error);
        }
    })
    .catch(error => {
        addLog('保存失败: ' + error, 'error');
        alert('保存失败: ' + error);
    });
}

function loadTemplate() {
    fetch('/api/list-flows')
    .then(res => res.json())
    .then(data => {
        if (data.success && data.flows.length > 0) {
            const flows = data.flows.map(f => f.replace('.json', ''));
            
            // 使用模态框显示流程列表
            const content = document.getElementById('modal-content');
            content.innerHTML = `
                <div class="space-y-3">
                    <div>
                        <label class="block text-sm font-medium text-gray-700 mb-2">请选择流程</label>
                        <div class="max-h-64 overflow-y-auto space-y-2">
                            ${flows.map(flow => `
                                <div class="flow-item p-3 border border-gray-300 rounded-lg hover:border-indigo-500 hover:bg-indigo-50 cursor-pointer transition-all" data-flow="${flow}">
                                    <div class="flex items-center gap-2">
                                        <i class="fa-solid fa-file-code text-indigo-600"></i>
                                        <span class="font-medium text-gray-800">${flow}</span>
                                    </div>
                                </div>
                            `).join('')}
                        </div>
                    </div>
                </div>
            `;
            
            // 添加点击事件
            document.querySelectorAll('.flow-item').forEach(item => {
                item.addEventListener('click', () => {
                    const flowName = item.getAttribute('data-flow');
                    loadFlowByName(flowName);
                    closeModal();
                });
            });
            
            document.getElementById('modal-confirm-btn').style.display = 'none';
            configModal.showModal();
        } else {
            alert('flowconfig文件夹中没有找到已保存的流程');
        }
    })
    .catch(error => {
        alert('获取流程列表失败: ' + error);
    });
}

function loadFlowByName(name) {
    fetch(`/api/load-flow/${encodeURIComponent(name)}`)
    .then(res => res.json())
    .then(data => {
        if (data.success) {
            actions = data.config.actions || [];
            document.getElementById('loop-count').value = data.config.loop_count || 3;
            
            // 优先加载新格式的多张截图
            if (data.config.screenshots && data.config.screenshots.length > 0) {
                screenshots = data.config.screenshots;
                currentScreenshotIndex = data.config.currentScreenshotIndex || 0;
                
                // 加载当前截图
                screenshotData = screenshots[currentScreenshotIndex];
                screenshotImage.src = screenshotData.image;
                screenshotImage.style.display = 'block';  // 显示图片
                loadingState.style.display = 'none';  // 隐藏加载状态
                overlayCanvas.style.display = 'block';  // 显示覆盖层
                
                screenshotImage.onload = () => {
                    // 等待多帧确保图片完全加载和页面稳定
                    requestAnimationFrame(() => {
                        requestAnimationFrame(() => {
                            updateOverlaySize();
                            // 再等待一帧确保缩放比例计算完成
                            requestAnimationFrame(() => {
                                renderAllActionBoxes();
                                renderSequence();
                                updateScreenshotNavigation();  // 更新截图导航
                            });
                        });
                    });
                };
                
                addLog(`流程已加载: ${name} (包含${screenshots.length}张截图)`, 'success');
                alert(`流程已加载！\n包含${screenshots.length}张截图`);
            }
            // 兼容旧格式的单张截图
            else if (data.config.screenshot) {
                screenshots = [data.config.screenshot];
                currentScreenshotIndex = 0;
                screenshotData = data.config.screenshot;
                screenshotImage.src = screenshotData.image;
                screenshotImage.style.display = 'block';  // 显示图片
                loadingState.style.display = 'none';  // 隐藏加载状态
                overlayCanvas.style.display = 'block';  // 显示覆盖层
                
                screenshotImage.onload = () => {
                    // 等待多帧确保图片完全加载和页面稳定
                    requestAnimationFrame(() => {
                        requestAnimationFrame(() => {
                            updateOverlaySize();
                            // 再等待一帧确保缩放比例计算完成
                            requestAnimationFrame(() => {
                                renderAllActionBoxes();
                                renderSequence();
                                updateScreenshotNavigation();
                            });
                        });
                    });
                };
                
                addLog('流程已加载: ' + name, 'success');
                alert('流程已加载！');
            }
            // 没有截图时创建虚拟背景
            else {
                renderSequence();
                if (actions.length > 0) {
                    screenshotData = {
                        width: 1920,
                        height: 1080,
                        image: 'data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iMTkyMCIgaGVpZ2h0PSIxMDgwIiB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciPjxyZWN0IHdpZHRoPSIxMDAlIiBoZWlnaHQ9IjEwMCUiIGZpbGw9IiNmM2Y0ZjYiLz48dGV4dCB4PSI1MCUiIHk9IjUwJSIgZm9udC1mYW1pbHk9IkFyaWFsIiBmb250LXNpemU9IjI0IiBmaWxsPSIjOWNhM2FmIiB0ZXh0LWFuY2hvcj0ibWlkZGxlIiBkb21pbmFudC1iYXNlbGluZT0ibWlkZGxlIj7or7fmiarlsY/lubbmt7vliqDmiJbmi5blhaXlt6Xlhbflm77moIfmnaXmmL7nprog5Yqo5L2c5L2N572uPC90ZXh0Pjwvc3ZnPg=='
                    };
                    screenshots = [screenshotData];
                    currentScreenshotIndex = 0;
                    screenshotImage.src = screenshotData.image;
                    screenshotImage.style.display = 'block';  // 显示图片
                    loadingState.style.display = 'none';  // 隐藏加载状态
                    overlayCanvas.style.display = 'block';  // 显示覆盖层
                    
                    screenshotImage.onload = () => {
                        // 等待多帧确保图片完全加载和页面稳定
                        requestAnimationFrame(() => {
                            requestAnimationFrame(() => {
                                updateOverlaySize();
                                // 再等待一帧确保缩放比例计算完成
                                requestAnimationFrame(() => {
                                    renderAllActionBoxes();
                                    updateScreenshotNavigation();
                                });
                            });
                        });
                    };
                }
                
                addLog('流程已加载: ' + name, 'success');
                alert('流程已加载！');
            }
        } else {
            alert('加载失败: ' + data.error);
        }
    })
    .catch(error => {
        alert('加载失败: ' + error);
    });
}

// ==================== 日志系统 ====================
function addLog(message, type = 'info', icon = null) {
    const typeColors = {
        'info': 'text-blue-300',
        'success': 'text-green-300',
        'warning': 'text-yellow-300',
        'error': 'text-red-300',
        'action': 'text-purple-300'
    };
    
    const color = typeColors[type] || typeColors['info'];
    const timestamp = new Date().toLocaleTimeString();
    
    const entry = document.createElement('div');
    entry.className = `log-entry ${color} mb-1`;
    entry.innerHTML = `${icon || ''} [${timestamp}] ${message}`;
    
    logContent.appendChild(entry);
    logContent.scrollTop = logContent.scrollHeight;
    
    logCount++;
    const badge = document.getElementById('log-badge');
    badge.textContent = logCount;
    badge.style.display = 'inline-block';
}

function toggleLogPanel() {
    isLogPanelOpen = !isLogPanelOpen;
    if (isLogPanelOpen) {
        logPanel.style.height = '250px';
        logCount = 0;
        document.getElementById('log-badge').style.display = 'none';
    } else {
        logPanel.style.height = '0';
    }
}

// ==================== 初始化 ====================

// 页面加载完成后的初始化
document.addEventListener('DOMContentLoaded', () => {
    // 确保初始状态正确
    screenshotScale = 1;
    
    // 等待DOM完全渲染
    requestAnimationFrame(() => {
        renderSequence();
        addLog('系统已就绪', 'success');
    });
});

// 窗口大小改变时重新计算
window.addEventListener('resize', () => {
    if (screenshotData) {
        // 延迟一帧确保窗口大小调整完成
        requestAnimationFrame(() => {
            updateOverlaySize();
            renderAllActionBoxes();
        });
    }
});

// 页面加载时的初始化（兼容性）
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initializeApp);
} else {
    initializeApp();
}

function initializeApp() {
    renderSequence();
    addLog('系统已就绪', 'success');
}
