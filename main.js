// ===== UTILITY FUNCTIONS =====
function showToast(message, type = 'info') {
    const toast = document.getElementById('toast');
    toast.textContent = message;
    toast.className = 'toast show ' + type;
    
    setTimeout(() => {
        toast.classList.remove('show');
    }, 3000);
}

function generateRoomCode() {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    let code = '';
    for (let i = 0; i < 6; i++) {
        code += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return code;
}

function sanitizeInput(input) {
    return input.trim().replace(/[<>]/g, '');
}

function getCurrentTime() {
    const now = new Date();
    return now.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
}

// ===== LANDING PAGE LOGIC =====
if (window.location.pathname.endsWith('index.html') || window.location.pathname === '/') {
    const nicknameInput = document.getElementById('nickname');
    const createRoomBtn = document.getElementById('createRoomBtn');
    const joinRoomBtn = document.getElementById('joinRoomBtn');
    const roomCodeInput = document.getElementById('roomCode');

    // Create Room
    createRoomBtn.addEventListener('click', () => {
        const nickname = sanitizeInput(nicknameInput.value);
        
        if (!nickname) {
            showToast('Please enter a nickname!', 'error');
            nicknameInput.focus();
            return;
        }

        if (nickname.length < 2) {
            showToast('Nickname must be at least 2 characters!', 'error');
            return;
        }

        const roomCode = generateRoomCode();
        
        // Store data in sessionStorage
        sessionStorage.setItem('nickname', nickname);
        sessionStorage.setItem('roomCode', roomCode);
        sessionStorage.setItem('isHost', 'true');
        
        // Redirect to chat
        window.location.href = 'chat.html';
    });

    // Join Room
    joinRoomBtn.addEventListener('click', () => {
        const nickname = sanitizeInput(nicknameInput.value);
        const roomCode = sanitizeInput(roomCodeInput.value).toUpperCase();
        
        if (!nickname) {
            showToast('Please enter a nickname!', 'error');
            nicknameInput.focus();
            return;
        }

        if (nickname.length < 2) {
            showToast('Nickname must be at least 2 characters!', 'error');
            return;
        }

        if (!roomCode) {
            showToast('Please enter a room code!', 'error');
            roomCodeInput.focus();
            return;
        }

        if (roomCode.length < 4) {
            showToast('Invalid room code!', 'error');
            return;
        }

        // Store data in sessionStorage
        sessionStorage.setItem('nickname', nickname);
        sessionStorage.setItem('roomCode', roomCode);
        sessionStorage.setItem('isHost', 'false');
        
        // Redirect to chat
        window.location.href = 'chat.html';
    });

    // Enter key support
    nicknameInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') {
            createRoomBtn.click();
        }
    });

    roomCodeInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') {
            joinRoomBtn.click();
        }
    });
}

// ===== CHAT PAGE LOGIC =====
if (window.location.pathname.endsWith('chat.html')) {
    // Get session data
    const nickname = sessionStorage.getItem('nickname');
    const roomCode = sessionStorage.getItem('roomCode');
    const isHost = sessionStorage.getItem('isHost') === 'true';

    // Redirect if no session data
    if (!nickname || !roomCode) {
        window.location.href = 'index.html';
    }

    // DOM Elements
    const roomCodeDisplay = document.getElementById('roomCodeDisplay');
    const copyRoomCodeBtn = document.getElementById('copyRoomCode');
    const leaveRoomBtn = document.getElementById('leaveRoomBtn');
    const messagesContainer = document.getElementById('messages');
    const messageForm = document.getElementById('messageForm');
    const messageInput = document.getElementById('messageInput');
    const sendBtn = document.getElementById('sendBtn');
    const userList = document.getElementById('userList');
    const userCount = document.getElementById('userCount');
    const charCount = document.getElementById('charCount');

    // Display room code
    roomCodeDisplay.textContent = roomCode;

    // Copy room code
    copyRoomCodeBtn.addEventListener('click', () => {
        navigator.clipboard.writeText(roomCode).then(() => {
            showToast('Room code copied!', 'success');
        });
    });

    // Leave room
    leaveRoomBtn.addEventListener('click', () => {
        if (confirm('Are you sure you want to leave the room?')) {
            sessionStorage.clear();
            window.location.href = 'index.html';
        }
    });

    // Character counter
    messageInput.addEventListener('input', () => {
        const length = messageInput.value.length;
        charCount.textContent = length;
        
        if (length > 450) {
            charCount.style.color = 'var(--neon-red)';
        } else {
            charCount.style.color = 'var(--text-muted)';
        }
    });

    // ===== WEBRTC & PEERJS LOGIC =====
    let peer;
    let connections = {}; // Store all peer connections
    let users = {}; // Store all users in the room

    // Initialize PeerJS
    function initializePeer() {
        try {
            // Use PeerJS cloud server
            if (isHost) {
                // Host uses room code as their peer ID
                peer = new Peer(roomCode, {
                    config: {
                        iceServers: [
                            { urls: 'stun:stun.l.google.com:19302' },
                            { urls: 'stun:stun1.l.google.com:19302' }
                        ]
                    }
                });
            } else {
                // Guests use random ID
                peer = new Peer({
                    config: {
                        iceServers: [
                            { urls: 'stun:stun.l.google.com:19302' },
                            { urls: 'stun:stun1.l.google.com:19302' }
                        ]
                    }
                });
            }

            peer.on('open', (id) => {
                console.log('My peer ID:', id);
                
                // Add self to users list
                users[id] = nickname;
                updateUserList();

                if (isHost) {
                    addSystemMessage(`Room created! Share code: ${roomCode}`);
                    showToast('Room created successfully!', 'success');
                } else {
                    // Guest connects to host
                    connectToHost();
                }
            });

            peer.on('connection', (conn) => {
                handleConnection(conn);
            });

            peer.on('error', (err) => {
                console.error('Peer error:', err);
                
                if (err.type === 'unavailable-id') {
                    showToast('Room code already in use or invalid!', 'error');
                    setTimeout(() => {
                        window.location.href = 'index.html';
                    }, 2000);
                } else if (err.type === 'peer-unavailable') {
                    showToast('Cannot connect to room. Host may be offline.', 'error');
                    setTimeout(() => {
                        window.location.href = 'index.html';
                    }, 2000);
                } else {
                    showToast('Connection error occurred!', 'error');
                }
            });

        } catch (error) {
            console.error('Error initializing peer:', error);
            showToast('Failed to initialize connection!', 'error');
        }
    }

    // Connect to host (for guests)
    function connectToHost() {
        const conn = peer.connect(roomCode);
        handleConnection(conn);
    }

    // Handle peer connection
    function handleConnection(conn) {
        connections[conn.peer] = conn;

        conn.on('open', () => {
            console.log('Connected to:', conn.peer);
            
            // Send introduction message
            conn.send({
                type: 'intro',
                nickname: nickname,
                peerId: peer.id
            });

            // If host, send current user list
            if (isHost) {
                conn.send({
                    type: 'userList',
                    users: users
                });
                
                // Broadcast new user to all other connections
                broadcastToOthers({
                    type: 'userJoined',
                    peerId: conn.peer,
                    nickname: 'Guest'
                }, conn.peer);
            }
        });

        conn.on('data', (data) => {
            handleData(data, conn);
        });

        conn.on('close', () => {
            console.log('Connection closed:', conn.peer);
            handleUserLeft(conn.peer);
        });

        conn.on('error', (err) => {
            console.error('Connection error:', err);
        });
    }

    // Handle incoming data
    function handleData(data, conn) {
        switch (data.type) {
            case 'intro':
                // Update user info
                users[data.peerId] = data.nickname;
                updateUserList();
                addSystemMessage(`${data.nickname} joined the room`);
                showToast(`${data.nickname} joined!`, 'success');
                
                // If host, broadcast to all
                if (isHost) {
                    broadcastToOthers({
                        type: 'userJoined',
                        peerId: data.peerId,
                        nickname: data.nickname
                    }, data.peerId);
                }
                break;

            case 'userList':
                // Receive user list from host
                users = { ...users, ...data.users };
                updateUserList();
                break;

            case 'userJoined':
                // New user joined
                users[data.peerId] = data.nickname;
                updateUserList();
                addSystemMessage(`${data.nickname} joined the room`);
                showToast(`${data.nickname} joined!`, 'success');
                break;

            case 'userLeft':
                // User left
                handleUserLeft(data.peerId, data.nickname);
                break;

            case 'message':
                // Receive message
                addMessage(data.nickname, data.message, data.peerId, data.time);
                
                // If host, broadcast to all other users
                if (isHost) {
                    broadcastToOthers(data, conn.peer);
                }
                break;
        }
    }

    // Broadcast message to all connections except sender
    function broadcastToOthers(data, excludePeer = null) {
        Object.keys(connections).forEach(peerId => {
            if (peerId !== excludePeer && connections[peerId]) {
                try {
                    connections[peerId].send(data);
                } catch (error) {
                    console.error('Error broadcasting to', peerId, error);
                }
            }
        });
    }

    // Broadcast to all connections including self handling
    function broadcast(data) {
        Object.keys(connections).forEach(peerId => {
            if (connections[peerId]) {
                try {
                    connections[peerId].send(data);
                } catch (error) {
                    console.error('Error broadcasting to', peerId, error);
                }
            }
        });
    }

    // Handle user leaving
    function handleUserLeft(peerId, leftNickname = null) {
        const userNickname = leftNickname || users[peerId] || 'User';
        
        delete users[peerId];
        delete connections[peerId];
        
        updateUserList();
        addSystemMessage(`${userNickname} left the room`);
        showToast(`${userNickname} left`, 'error');

        // Broadcast to others
        if (isHost) {
            broadcast({
                type: 'userLeft',
                peerId: peerId,
                nickname: userNickname
            });
        }
    }

    // Update user list UI
    function updateUserList() {
        userList.innerHTML = '';
        const userIds = Object.keys(users);
        
        userCount.textContent = userIds.length;

        userIds.forEach(userId => {
            const li = document.createElement('li');
            li.className = 'user-item';
            if (userId === peer.id) {
                li.classList.add('you');
            }
            li.textContent = users[userId];
            userList.appendChild(li);
        });
    }

    // Add message to chat
    function addMessage(author, content, peerId, time) {
        const messageDiv = document.createElement('div');
        messageDiv.className = 'message';
        
        // Determine if it's current user's message
        if (peerId === peer.id) {
            messageDiv.classList.add('user');
        } else {
            messageDiv.classList.add('other');
        }

        messageDiv.innerHTML = `
            <div class="message-header">
                <span class="message-author">${sanitizeInput(author)}</span>
                <span class="message-time">${time}</span>
            </div>
            <div class="message-content">${sanitizeInput(content)}</div>
        `;

        messagesContainer.appendChild(messageDiv);
        messagesContainer.scrollTop = messagesContainer.scrollHeight;
    }

    // Add system message
    function addSystemMessage(content) {
        const messageDiv = document.createElement('div');
        messageDiv.className = 'message system';
        messageDiv.innerHTML = `
            <div class="message-content">${sanitizeInput(content)}</div>
        `;
        messagesContainer.appendChild(messageDiv);
        messagesContainer.scrollTop = messagesContainer.scrollHeight;
    }

    // Send message
    messageForm.addEventListener('submit', (e) => {
        e.preventDefault();
        
        const message = sanitizeInput(messageInput.value);
        
        if (!message) {
            showToast('Please enter a message!', 'error');
            return;
        }

        if (message.length > 500) {
            showToast('Message too long! Max 500 characters.', 'error');
            return;
        }

        const time = getCurrentTime();
        const messageData = {
            type: 'message',
            nickname: nickname,
            message: message,
            peerId: peer.id,
            time: time
        };

        // Add to own chat
        addMessage(nickname, message, peer.id, time);

        // Broadcast to all connections
        broadcast(messageData);

        // Clear input
        messageInput.value = '';
        charCount.textContent = '0';
        charCount.style.color = 'var(--text-muted)';
    });

    // Initialize peer connection
    initializePeer();

    // Cleanup on page unload
    window.addEventListener('beforeunload', () => {
        if (peer) {
            // Notify others that user is leaving
            broadcast({
                type: 'userLeft',
                peerId: peer.id,
                nickname: nickname
            });
            
            peer.destroy();
        }
    });
}
