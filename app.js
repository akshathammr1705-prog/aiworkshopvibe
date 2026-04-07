let hfApiKey = localStorage.getItem('hf_api_key') || '';
let hfChatHistory = [];
const HF_MODEL = 'openai/gpt-oss-120b';
const HF_API_BASE = 'https://router.huggingface.co/v1/chat/completions';
const FLUX_MODEL = 'black-forest-labs/FLUX.1-schnell';
const FLUX_API_URL = `https://router.huggingface.co/hf-inference/models/${FLUX_MODEL}`;

document.addEventListener('DOMContentLoaded', () => {
    // Populate API Key
    const apiKeyInput = document.getElementById('hf-api-key');
    if (hfApiKey) apiKeyInput.value = hfApiKey;

    // Configure marked.js
    if (window.marked) {
        marked.setOptions({
            breaks: true,
            gfm: true
        });
    }

    // Sidebar navigation logic
    const navItems = document.querySelectorAll('.nav-item');
    const viewContainers = document.querySelectorAll('.view-container');

    navItems.forEach(item => {
        item.addEventListener('click', () => {
            // Remove active from all nav items
            navItems.forEach(n => n.classList.remove('active'));
            // Add active to clicked one
            item.classList.add('active');

            // Switch views
            const targetViewId = item.id === 'nav-hf' ? 'hf-view' : 'img-view';
            viewContainers.forEach(view => {
                if (view.id === targetViewId) {
                    view.classList.remove('hidden');
                    // slight delay to restart animation
                    setTimeout(() => view.classList.add('active'), 10);
                } else {
                    view.classList.add('hidden');
                    view.classList.remove('active');
                }
            });
        });
    });

    // HF Key save
    document.getElementById('save-hf-key').addEventListener('click', () => {
        const key = apiKeyInput.value.trim();
        hfApiKey = key;
        localStorage.setItem('hf_api_key', key);
        showNotification('API Key saved successfully! 🔐', 'success');
    });

    // Chat logic
    const hfUserInput = document.getElementById('hf-user-input');
    const hfSendBtn = document.getElementById('hf-send-btn');
    const clearChatBtn = document.getElementById('clear-hf-chat');
    const hfMessages = document.getElementById('hf-messages');

    hfUserInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            sendHfMessage();
        }
    });

    hfUserInput.addEventListener('input', () => {
        hfUserInput.style.height = 'auto';
        hfUserInput.style.height = hfUserInput.scrollHeight + 'px';
    });

    hfSendBtn.addEventListener('click', sendHfMessage);

    clearChatBtn.addEventListener('click', () => {
        hfChatHistory = [];
        hfMessages.innerHTML = '';
        appendMessage('assistant', '🗑️ Chat cleared!');
    });

    async function sendHfMessage() {
        const text = hfUserInput.value.trim();
        if (!text) return;
        if (!hfApiKey) {
            showNotification('Please set your HF API token in the sidebar first.', 'error');
            return;
        }

        hfUserInput.value = '';
        hfUserInput.style.height = 'auto';

        // User bubble
        appendMessage('user', text, true);
        hfChatHistory.push({role: 'user', content: text});

        // Loading indicator
        const typingId = 'typing-' + Date.now();
        appendTypingIndicator(typingId);

        try {
            const reply = await callHfApi(hfChatHistory);
            removeTypingIndicator(typingId);
            appendMessage('assistant', reply, false);
            hfChatHistory.push({role: 'assistant', content: reply});
        } catch (err) {
            removeTypingIndicator(typingId);
            showNotification(err.message, 'error');
        }
    }

    function appendMessage(role, content, isRawUser = false) {
        const msgDiv = document.createElement('div');
        msgDiv.className = `message ${role}`;
        
        const contentDiv = document.createElement('div');
        contentDiv.className = 'message-content';
        
        if (role === 'user' || isRawUser) {
            contentDiv.textContent = content; // User text as raw string
        } else {
            contentDiv.innerHTML = marked.parse(content);
            // Highlight code blocks
            const codeBlocks = contentDiv.querySelectorAll('pre code');
            codeBlocks.forEach(block => {
                Prism.highlightElement(block);
            });
        }

        msgDiv.appendChild(contentDiv);
        hfMessages.appendChild(msgDiv);
        hfMessages.scrollTop = hfMessages.scrollHeight;
    }

    function appendTypingIndicator(id) {
        const typingDiv = document.createElement('div');
        typingDiv.className = 'typing';
        typingDiv.id = id;
        typingDiv.innerHTML = '<span></span><span></span><span></span>';
        hfMessages.appendChild(typingDiv);
        hfMessages.scrollTop = hfMessages.scrollHeight;
    }

    function removeTypingIndicator(id) {
        const el = document.getElementById(id);
        if (el) el.remove();
    }

    async function callHfApi(history) {
        const res = await fetch(HF_API_BASE, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${hfApiKey}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                model: HF_MODEL,
                messages: [{role: 'system', content: 'You are an intelligent AI assistant in HF Studio.'}, ...history],
                max_tokens: 2048,
                temperature: 0.7,
                stream: false
            })
        });

        if (!res.ok) {
            const errJson = await res.json().catch(() => ({}));
            throw new Error(errJson.error?.message || `API Error: ${res.status}`);
        }

        const data = await res.json();
        return data.choices[0].message.content;
    }

    // Image logic
    const imgPrompt = document.getElementById('img-prompt');
    const imgSteps = document.getElementById('img-steps');
    const imgSeed = document.getElementById('img-seed');
    const imgGenerateBtn = document.getElementById('img-generate-btn');
    const imgOutput = document.getElementById('img-output');
    const imgActions = document.getElementById('img-actions');
    const imgDownload = document.getElementById('img-download');

    imgGenerateBtn.addEventListener('click', generateImage);
    imgPrompt.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && e.ctrlKey) {
            e.preventDefault();
            generateImage();
        }
    });

    async function generateImage() {
        const prompt = imgPrompt.value.trim();
        if (!prompt) return;
        if (!hfApiKey) {
            showNotification('Please set your HF API token in the sidebar first.', 'error');
            return;
        }

        setImgLoading(true);

        const body = {
            inputs: prompt,
            parameters: { num_inference_steps: parseInt(imgSteps.value) }
        };
        const seedValue = imgSeed.value.trim();
        if (seedValue) {
            body.parameters.seed = parseInt(seedValue);
        }

        try {
            const res = await fetch(FLUX_API_URL, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${hfApiKey}`,
                    'Content-Type': 'application/json',
                    'Accept': 'image/png'
                },
                body: JSON.stringify(body)
            });

            if (!res.ok) {
                const errText = await res.text();
                let errorMessage = `API Error: ${res.status}`;
                try {
                    const errJson = JSON.parse(errText);
                    errorMessage = errJson.error || errorMessage;
                } catch(e) {}
                throw new Error(errorMessage);
            }

            const blob = await res.blob();
            const objectUrl = URL.createObjectURL(blob);

            imgOutput.innerHTML = '';
            imgOutput.classList.remove('img-output-placeholder');
            imgOutput.classList.add('img-output-result');

            const imgEl = document.createElement('img');
            imgEl.className = 'generated-image';
            imgEl.src = objectUrl;
            imgOutput.appendChild(imgEl);

            imgDownload.href = objectUrl;
            imgDownload.download = `flux-${Date.now()}.png`;
            imgActions.classList.remove('hidden');

            showNotification('Image generated! 🎨', 'success');

        } catch (err) {
            imgOutput.innerHTML = `<p style="color:#ef4444;text-align:center;">Error: ${err.message}</p>`;
            showNotification(err.message, 'error');
        } finally {
            setImgLoading(false);
        }
    }

    function setImgLoading(isLoading) {
        if (isLoading) {
            imgGenerateBtn.disabled = true;
            imgGenerateBtn.innerHTML = '<span class="btn-spinner"></span> Generating...';
            
            imgOutput.className = 'img-output-placeholder';
            imgOutput.innerHTML = `
                <div class="flux-loader">
                    <div class="flux-bar"></div>
                    <div class="flux-bar"></div>
                    <div class="flux-bar"></div>
                    <div class="flux-bar"></div>
                </div>
            `;
            imgActions.classList.add('hidden');
        } else {
            imgGenerateBtn.disabled = false;
            imgGenerateBtn.innerHTML = `
                <svg width="20" height="20" viewBox="0 0 24 24"><path d="M8 5v14l11-7z" fill="currentColor"/></svg>
                Generate Image
            `;
        }
    }

    // Toast logic
    function showNotification(message, type) {
        const toast = document.createElement('div');
        toast.className = `toast toast-${type === 'success' ? 'success' : 'error'}`;
        toast.textContent = message;
        document.body.appendChild(toast);

        setTimeout(() => {
            toast.classList.add('hide');
            setTimeout(() => toast.remove(), 300);
        }, 3000);
    }
});
