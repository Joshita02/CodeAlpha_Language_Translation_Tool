document.addEventListener('DOMContentLoaded', () => {
    // --- DOM Elements ---
    const sourceLangSelect = document.getElementById('sourceLangSelect');
    const targetLangSelect = document.getElementById('targetLangSelect');
    const swapLanguagesBtn = document.getElementById('swapLanguagesBtn');
    const sourceTextarea = document.getElementById('sourceTextarea');
    const targetOutputDiv = document.getElementById('targetOutputDiv');
    const clearInputBtn = document.getElementById('clearInputBtn');
    const speechToTextBtn = document.getElementById('speechToTextBtn');
    const textToSpeechBtn = document.getElementById('textToSpeechBtn');
    const recordingVisualizer = document.getElementById('recordingVisualizer');
    const playbackVisualizer = document.getElementById('playbackVisualizer');
    const translateSubmitBtn = document.getElementById('translateSubmitBtn');
    const themeToggleBtn = document.getElementById('themeToggleBtn');
    const historyToggleBtn = document.getElementById('historyToggleBtn');
    const historyDrawerCard = document.getElementById('historyDrawerCard');
    const historyListContainer = document.getElementById('historyListContainer');
    const clearHistoryBtn = document.getElementById('clearHistoryBtn');
    const sourceCharCount = document.getElementById('sourceCharCount');
    const copyTranslationBtn = document.getElementById('copyTranslationBtn');
    const apiStatusDot = document.getElementById('apiStatusDot');
    const apiStatusText = document.getElementById('apiStatusText');
    const toastContainer = document.getElementById('toastContainer');
    // --- State variables ---
    let translationTimeout = null;
    let recognition = null;
    let isRecording = false;
    let speechSynth = window.speechSynthesis;
    let synthUtterance = null;
    let isSpeaking = false;
    let translationHistory = [];
    // --- Initialize Languages Dropdowns ---
    function initLanguages() {
        // Populate source language dropdown
        Object.keys(languages).forEach(key => {
            const option = document.createElement('option');
            option.value = key;
            option.textContent = languages[key].name;
            sourceLangSelect.appendChild(option);
        });
        // Populate target language dropdown (without "Detect Language")
        Object.keys(languages).forEach(key => {
            const option = document.createElement('option');
            option.value = key;
            option.textContent = languages[key].name;
            targetLangSelect.appendChild(option);
        });
        // Set defaults
        sourceLangSelect.value = 'en';
        targetLangSelect.value = 'es';
    }
    // --- Toast Notifications ---
    function showToast(message, type = 'success') {
        const toast = document.createElement('div');
        toast.className = `toast ${type}`;
        
        let iconClass = 'fa-circle-check';
        if (type === 'error') iconClass = 'fa-circle-exclamation';
        if (type === 'info') iconClass = 'fa-circle-info';
        toast.innerHTML = `
            <i class="fa-solid ${iconClass} toast-icon"></i>
            <span class="toast-message">${message}</span>
        `;
        
        toastContainer.appendChild(toast);
        
        // Remove toast after animation completes (3s total)
        setTimeout(() => {
            toast.style.animation = 'slideInToast 0.3s ease-in reverse forwards';
            setTimeout(() => {
                toast.remove();
            }, 300);
        }, 3000);
    }
    // --- API Translation Service ---
    async function translateText() {
        const text = sourceTextarea.value.trim();
        if (!text) {
            targetOutputDiv.textContent = 'Translation will appear here...';
            targetOutputDiv.classList.add('placeholder');
            return;
        }
        const sourceLang = sourceLangSelect.value;
        const targetLang = targetLangSelect.value;
        if (sourceLang === targetLang) {
            targetOutputDiv.textContent = text;
            targetOutputDiv.classList.remove('placeholder');
            return;
        }
        updateStatus('loading', 'Translating...');
        try {
            // MyMemory API endpoint
            const langPair = `${sourceLang}|${targetLang}`;
            const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(text)}&langpair=${langPair}`;
            
            const response = await fetch(url);
            if (!response.ok) {
                throw new Error('Network response was not ok');
            }
            
            const data = await response.json();
            
            if (data.responseData) {
                const translated = data.responseData.translatedText;
                targetOutputDiv.textContent = translated;
                targetOutputDiv.classList.remove('placeholder');
                updateStatus('success', 'Ready');
                
                // Add to history
                saveTranslationToHistory(text, translated, sourceLang, targetLang);
            } else {
                throw new Error('Translation failed');
            }
        } catch (error) {
            console.error('Translation error:', error);
            updateStatus('error', 'Translation Error');
            showToast('Unable to complete translation. Please check connection.', 'error');
        }
    }
    // Debounced automatic translation trigger
    function queueTranslation() {
        clearTimeout(translationTimeout);
        translationTimeout = setTimeout(() => {
            translateText();
        }, 800);
    }
    // Update status dot visual indicator
    function updateStatus(state, text) {
        apiStatusDot.className = 'status-dot';
        apiStatusText.textContent = text;
        
        if (state === 'loading') {
            apiStatusDot.classList.add('loading');
        } else if (state === 'error') {
            apiStatusDot.classList.add('error');
        } else {
            apiStatusDot.classList.add('success');
        }
    }
    // --- Web Speech: Speech to Text (Recognition) ---
    function initSpeechRecognition() {
        const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
        if (!SpeechRecognition) {
            speechToTextBtn.style.display = 'none';
            console.log('Speech recognition not supported in this browser.');
            return;
        }
        recognition = new SpeechRecognition();
        recognition.continuous = false;
        recognition.interimResults = false;
        recognition.onstart = () => {
            isRecording = true;
            speechToTextBtn.classList.add('active');
            recordingVisualizer.classList.add('active');
            sourceTextarea.placeholder = 'Listening... Speak now...';
            showToast('Voice recording started', 'info');
        };
        recognition.onerror = (e) => {
            console.error('Speech recognition error:', e.error);
            stopRecording();
            showToast('Voice recognition failed. Try again.', 'error');
        };
        recognition.onend = () => {
            stopRecording();
        };
        recognition.onresult = (event) => {
            const transcript = event.results[0][0].transcript;
            
            // Append or insert transcript text
            if (sourceTextarea.value.trim() === '') {
                sourceTextarea.value = transcript;
            } else {
                sourceTextarea.value = sourceTextarea.value.trim() + ' ' + transcript;
            }
            
            triggerTextareaChange();
            translateText();
        };
    }
    function stopRecording() {
        isRecording = false;
        speechToTextBtn.classList.remove('active');
        recordingVisualizer.classList.remove('active');
        sourceTextarea.placeholder = 'Type or paste text to translate...';
    }
    function toggleRecording() {
        if (!recognition) {
            showToast('Voice input is not supported in this browser.', 'error');
            return;
        }
        if (isRecording) {
            recognition.stop();
        } else {
            // Set recognition language locale
            const sourceKey = sourceLangSelect.value;
            recognition.lang = sourceKey === 'auto' ? 'en-US' : (languages[sourceKey]?.locale || 'en-US');
            
            try {
                recognition.start();
            } catch (err) {
                console.error('Failed to start recognition:', err);
                recognition.stop();
            }
        }
    }
    // --- Web Speech: Text to Speech (Synthesis) ---
    function speakText() {
        const text = targetOutputDiv.textContent;
        if (targetOutputDiv.classList.contains('placeholder') || !text.trim()) {
            showToast('No text available to read.', 'info');
            return;
        }
        if (isSpeaking) {
            speechSynth.cancel();
            stopSpeaking();
            return;
        }
        const targetKey = targetLangSelect.value;
        const locale = languages[targetKey]?.locale || 'en-US';
        synthUtterance = new SpeechSynthesisUtterance(text);
        synthUtterance.lang = locale;
        // Try to find native system voice matching the selected language locale
        if (speechSynth.getVoices().length > 0) {
            const voices = speechSynth.getVoices();
            const matchingVoice = voices.find(voice => voice.lang.toLowerCase().includes(locale.toLowerCase()));
            if (matchingVoice) {
                synthUtterance.voice = matchingVoice;
            }
        }
        synthUtterance.onstart = () => {
            isSpeaking = true;
            textToSpeechBtn.classList.add('playing');
            playbackVisualizer.classList.add('active');
        };
        synthUtterance.onend = () => {
            stopSpeaking();
        };
        synthUtterance.onerror = (err) => {
            console.error('Speech synthesis error:', err);
            stopSpeaking();
        };
        speechSynth.speak(synthUtterance);
    }
    function stopSpeaking() {
        isSpeaking = false;
        textToSpeechBtn.classList.remove('playing');
        playbackVisualizer.classList.remove('active');
    }
    // --- Translation History management ---
    function loadHistory() {
        const stored = localStorage.getItem('polyglot_history');
        if (stored) {
            try {
                translationHistory = JSON.parse(stored);
            } catch (e) {
                translationHistory = [];
            }
        }
        renderHistory();
    }
    function saveTranslationToHistory(sourceText, translatedText, sourceLang, targetLang) {
        // Prevent duplicate consecutive translations
        if (translationHistory.length > 0) {
            const latest = translationHistory[0];
            if (latest.sourceText.trim() === sourceText.trim() && latest.sourceLang === sourceLang && latest.targetLang === targetLang) {
                return;
            }
        }
        const newItem = {
            id: Date.now().toString(),
            sourceText,
            translatedText,
            sourceLang,
            targetLang,
            date: new Date().toLocaleDateString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
        };
        // Prepend and limit to 10 entries
        translationHistory.unshift(newItem);
        if (translationHistory.length > 10) {
            translationHistory.pop();
        }
        localStorage.setItem('polyglot_history', JSON.stringify(translationHistory));
        renderHistory();
    }
    function renderHistory() {
        historyListContainer.innerHTML = '';
        
        if (translationHistory.length === 0) {
            historyListContainer.innerHTML = `
                <div class="history-empty">
                    <i class="fa-regular fa-folder-open"></i>
                    <p>No recent translations. Start translating to build history!</p>
                </div>
            `;
            clearHistoryBtn.disabled = true;
            return;
        }
        clearHistoryBtn.disabled = false;
        translationHistory.forEach(item => {
            const sourceLangName = item.sourceLang === 'auto' ? 'Auto' : (languages[item.sourceLang]?.name || item.sourceLang);
            const targetLangName = languages[item.targetLang]?.name || item.targetLang;
            const div = document.createElement('div');
            div.className = 'history-item';
            div.innerHTML = `
                <div class="history-meta">
                    <span class="history-lang-badge">${sourceLangName} &rarr; ${targetLangName}</span>
                    <span>${item.date}</span>
                </div>
                <div class="history-text">${escapeHtml(item.sourceText)}</div>
                <div class="history-translation">${escapeHtml(item.translatedText)}</div>
            `;
            
            // Click to load history item
            div.addEventListener('click', () => {
                sourceLangSelect.value = item.sourceLang;
                targetLangSelect.value = item.targetLang;
                sourceTextarea.value = item.sourceText;
                targetOutputDiv.textContent = item.translatedText;
                targetOutputDiv.classList.remove('placeholder');
                triggerTextareaChange();
                showToast('Loaded translation from history', 'info');
            });
            historyListContainer.appendChild(div);
        });
    }
    function clearHistory() {
        translationHistory = [];
        localStorage.removeItem('polyglot_history');
        renderHistory();
        showToast('History cleared', 'info');
    }
    function escapeHtml(str) {
        return str
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#039;");
    }
    // Helper to calculate word/char stats
    function triggerTextareaChange() {
        const text = sourceTextarea.value;
        sourceCharCount.textContent = text.length;
    }
    // --- Interactive Layout Events ---
    // Swap Languages functionality
    swapLanguagesBtn.addEventListener('click', () => {
        const sourceVal = sourceLangSelect.value;
        const targetVal = targetLangSelect.value;
        // "Detect Language" can't be in target select, so swap with english fallback
        if (sourceVal === 'auto') {
            sourceLangSelect.value = targetVal;
            targetLangSelect.value = 'en';
        } else {
            sourceLangSelect.value = targetVal;
            targetLangSelect.value = sourceVal;
        }
        // Swap Text content as well
        const sourceText = sourceTextarea.value;
        const targetText = targetOutputDiv.textContent;
        if (targetText && !targetOutputDiv.classList.contains('placeholder')) {
            sourceTextarea.value = targetText;
            targetOutputDiv.textContent = sourceText || 'Translation will appear here...';
            if (!sourceText) {
                targetOutputDiv.classList.add('placeholder');
            } else {
                targetOutputDiv.classList.remove('placeholder');
            }
        }
        
        triggerTextareaChange();
        translateText();
        showToast('Languages Swapped', 'info');
    });
    // Clear input button click
    clearInputBtn.addEventListener('click', () => {
        sourceTextarea.value = '';
        targetOutputDiv.textContent = 'Translation will appear here...';
        targetOutputDiv.classList.add('placeholder');
        triggerTextareaChange();
        sourceTextarea.focus();
    });
    // Copy translation to clipboard
    copyTranslationBtn.addEventListener('click', async () => {
        const text = targetOutputDiv.textContent;
        if (targetOutputDiv.classList.contains('placeholder') || !text.trim()) {
            showToast('No translation to copy.', 'info');
            return;
        }
        try {
            await navigator.clipboard.writeText(text);
            showToast('Translation copied to clipboard!', 'success');
            
            // Icon feedback animation
            const icon = copyTranslationBtn.querySelector('i');
            icon.className = 'fa-solid fa-check';
            copyTranslationBtn.style.color = 'var(--color-success)';
            setTimeout(() => {
                icon.className = 'fa-solid fa-copy';
                copyTranslationBtn.style.color = '';
            }, 2000);
        } catch (e) {
            showToast('Copy failed. Please manually select and copy.', 'error');
        }
    });
    // Manual translate button click
    translateSubmitBtn.addEventListener('click', translateText);
    // Text area live typing trigger
    sourceTextarea.addEventListener('input', () => {
        triggerTextareaChange();
        queueTranslation();
    });
    // Listeners for changing languages
    sourceLangSelect.addEventListener('change', translateText);
    targetLangSelect.addEventListener('change', translateText);
    // Recording and Synthesis clicks
    speechToTextBtn.addEventListener('click', toggleRecording);
    textToSpeechBtn.addEventListener('click', speakText);
    // History Sidebar drawer toggle
    historyToggleBtn.addEventListener('click', () => {
        historyDrawerCard.classList.toggle('hidden');
        // Toggle responsive widths if needed
        const appWrapper = document.querySelector('.app-wrapper');
        if (historyDrawerCard.classList.contains('hidden')) {
            appWrapper.classList.add('full-width');
            historyToggleBtn.classList.remove('active');
        } else {
            appWrapper.classList.remove('full-width');
            historyToggleBtn.classList.add('active');
        }
    });
    clearHistoryBtn.addEventListener('click', clearHistory);
    // --- Theme Control (Dark/Light Mode) ---
    function initTheme() {
        const currentTheme = localStorage.getItem('polyglot_theme') || 'dark';
        document.documentElement.setAttribute('data-theme', currentTheme);
        updateThemeBtnIcon(currentTheme);
    }
    themeToggleBtn.addEventListener('click', () => {
        const current = document.documentElement.getAttribute('data-theme');
        const next = current === 'dark' ? 'light' : 'dark';
        
        document.documentElement.setAttribute('data-theme', next);
        localStorage.setItem('polyglot_theme', next);
        updateThemeBtnIcon(next);
        showToast(`Switched to ${next} theme`, 'info');
    });
    function updateThemeBtnIcon(theme) {
        const icon = themeToggleBtn.querySelector('i');
        if (theme === 'dark') {
            icon.className = 'fa-solid fa-sun';
            themeToggleBtn.setAttribute('data-tooltip', 'Light Mode');
        } else {
            icon.className = 'fa-solid fa-moon';
            themeToggleBtn.setAttribute('data-tooltip', 'Dark Mode');
        }
    }
    // --- App Start Operations ---
    initLanguages();
    initSpeechRecognition();
    loadHistory();
    initTheme();
    // Ensure voices are loaded for speech synthesis
    if (speechSynth && speechSynth.onvoiceschanged !== undefined) {
        speechSynth.onvoiceschanged = () => {
            // Trigger pre-fetching of voices on browser support
            speechSynth.getVoices();
        };
    }
});
