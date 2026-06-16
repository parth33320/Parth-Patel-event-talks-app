document.addEventListener('DOMContentLoaded', () => {
    // State
    let releaseNotes = [];
    let activeCategory = 'All';
    let searchQuery = '';
    let selectedTextForTweet = '';

    // DOM Elements
    const themeToggle = document.getElementById('theme-toggle');
    const refreshBtn = document.getElementById('refresh-btn');
    const refreshIcon = refreshBtn.querySelector('.refresh-spinner');
    const searchInput = document.getElementById('search-input');
    const categoryFiltersContainer = document.getElementById('category-filters');
    const feedContainer = document.getElementById('feed-container');
    const updateCountElem = document.getElementById('update-count');
    const cacheTimeElem = document.getElementById('cache-time');
    
    // Modal DOM Elements
    const tweetModal = document.getElementById('tweet-modal');
    const tweetTextarea = document.getElementById('tweet-textarea');
    const charCounter = document.getElementById('char-counter');
    const closeModalBtn = document.getElementById('close-modal-btn');
    const cancelTweetBtn = document.getElementById('cancel-tweet-btn');
    const sendTweetBtn = document.getElementById('send-tweet-btn');
    const floatingTweetBtn = document.getElementById('floating-tweet-btn');

    // 1. Theme Management
    const savedTheme = localStorage.getItem('theme') || 'dark';
    if (savedTheme === 'light') {
        document.body.classList.remove('dark-theme');
        document.body.classList.add('light-theme');
    }

    themeToggle.addEventListener('click', () => {
        if (document.body.classList.contains('dark-theme')) {
            document.body.classList.replace('dark-theme', 'light-theme');
            localStorage.setItem('theme', 'light');
        } else {
            document.body.classList.replace('light-theme', 'dark-theme');
            localStorage.setItem('theme', 'dark');
        }
    });

    // 2. Fetch Data
    async function fetchReleaseNotes(force = false) {
        setLoadingState(true);
        try {
            const url = `/api/release-notes${force ? '?force=true' : ''}`;
            const response = await fetch(url);
            const result = await response.json();
            
            if (result.success) {
                releaseNotes = result.data;
                renderCategories(releaseNotes);
                renderFeed();
                updateStatusBar(result);
            } else {
                showError(result.error || 'Failed to fetch release notes.');
            }
        } catch (error) {
            showError('Network error. Make sure the Flask server is running.');
            console.error(error);
        } finally {
            setLoadingState(false);
        }
    }

    function setLoadingState(isLoading) {
        if (isLoading) {
            refreshIcon.classList.add('spinning');
            refreshBtn.disabled = true;
            feedContainer.innerHTML = `
                <div class="skeleton-container">
                    <div class="skeleton-card"></div>
                    <div class="skeleton-card"></div>
                    <div class="skeleton-card"></div>
                </div>
            `;
        } else {
            refreshIcon.classList.remove('spinning');
            refreshBtn.disabled = false;
        }
    }

    function updateStatusBar(result) {
        const count = getFilteredNotes().length;
        updateCountElem.textContent = `${count} update${count !== 1 ? 's' : ''} found`;
        
        if (result.last_updated) {
            const date = new Date(result.last_updated * 1000);
            cacheTimeElem.textContent = `Last sync: ${date.toLocaleTimeString()}`;
        }
    }

    function showError(message) {
        feedContainer.innerHTML = `
            <div class="empty-state">
                <svg viewBox="0 0 24 24" width="48" height="48" stroke="currentColor" stroke-width="1.5" fill="none" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect><line x1="9" y1="9" x2="15" y2="15"></line><line x1="15" y1="9" x2="9" y2="15"></line></svg>
                <h3>Oops, something went wrong</h3>
                <p>${message}</p>
                <button class="primary-btn" style="margin-top: 16px;" onclick="location.reload()">Try Again</button>
            </div>
        `;
    }

    // 3. Category Pills Generation
    function renderCategories(notes) {
        const categories = ['All'];
        notes.forEach(note => {
            if (note.type && !categories.includes(note.type)) {
                categories.push(note.type);
            }
        });

        categoryFiltersContainer.innerHTML = categories.map(cat => `
            <button class="filter-pill ${cat === activeCategory ? 'active' : ''}" data-category="${cat}">
                ${cat}
            </button>
        `).join('');

        // Re-attach listeners to pills
        document.querySelectorAll('.filter-pill').forEach(pill => {
            pill.addEventListener('click', (e) => {
                document.querySelectorAll('.filter-pill').forEach(p => p.classList.remove('active'));
                e.target.classList.add('active');
                activeCategory = e.target.dataset.category;
                renderFeed();
                updateStatusBar({ last_updated: Date.now() / 1000 }); // visual refresh
            });
        });
    }

    // 4. Filtering Logic
    function getFilteredNotes() {
        return releaseNotes.filter(note => {
            const matchesCategory = activeCategory === 'All' || note.type === activeCategory;
            const matchesSearch = searchQuery === '' || 
                note.text.toLowerCase().includes(searchQuery.toLowerCase()) ||
                note.type.toLowerCase().includes(searchQuery.toLowerCase()) ||
                note.date.toLowerCase().includes(searchQuery.toLowerCase());
            return matchesCategory && matchesSearch;
        });
    }

    // 5. Render Feed Cards
    function renderFeed() {
        const filtered = getFilteredNotes();
        if (filtered.length === 0) {
            feedContainer.innerHTML = `
                <div class="empty-state">
                    <svg viewBox="0 0 24 24" width="48" height="48" stroke="currentColor" stroke-width="1.5" fill="none" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line></svg>
                    <h3>No updates found</h3>
                    <p>Try searching for a different keyword or category.</p>
                </div>
            `;
            return;
        }

        feedContainer.innerHTML = filtered.map((note, index) => {
            const normalizedType = note.type ? note.type.toLowerCase() : 'update';
            return `
                <article class="card" data-index="${index}">
                    <div class="card-header">
                        <div class="card-meta">
                            <span class="date-badge">${note.date}</span>
                            <span class="type-tag ${normalizedType}">${note.type}</span>
                        </div>
                        <div class="card-actions">
                            <a href="${note.link}" target="_blank" class="card-btn" title="View Source Release Note">
                                <svg viewBox="0 0 24 24" width="16" height="16" stroke="currentColor" stroke-width="2.5" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6M15 3h6v6M10 14L21 3"/></svg>
                            </a>
                            <button class="card-btn tweet-btn-icon" title="Tweet update" data-date="${note.date}" data-type="${note.type}" data-text="${encodeURIComponent(note.text)}" data-link="${note.link}">
                                <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/></svg>
                            </button>
                        </div>
                    </div>
                    <div class="card-content">
                        ${note.html}
                    </div>
                </article>
            `;
        }).join('');

        // Attach Tweet button click event listeners
        document.querySelectorAll('.tweet-btn-icon').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const target = e.currentTarget;
                const date = target.dataset.date;
                const type = target.dataset.type;
                const rawText = decodeURIComponent(target.dataset.text);
                const link = target.dataset.link;
                
                // Format default tweet
                const cleanedText = cleanTextForTweet(rawText);
                const tweetTemplate = `BigQuery Release Update [${date}] (${type}): ${cleanedText}`;
                
                // Check if length matches, otherwise truncate
                openTweetModal(tweetTemplate, link);
            });
        });
    }

    // Utility to clean the text from markdown / extra HTML artifacts
    function cleanTextForTweet(text) {
        // Strip markdown backticks
        let clean = text.replace(/`([^`]+)`/g, '$1');
        // Clean multiple newlines and spaces
        clean = clean.replace(/\s+/g, ' ');
        return clean.trim();
    }

    // 6. Tweet Modal Management
    let currentTweetLink = '';
    
    function openTweetModal(initialText, link = '') {
        currentTweetLink = link;
        
        // Twitter Share Intent handles link append. We want to fit within 280 minus link length
        const linkLength = link ? 24 : 0; // standard Twitter url wrapping length is 23
        const maxTweetLength = 280 - linkLength - 1; // 1 space
        
        let displayVal = initialText;
        if (displayVal.length > maxTweetLength) {
            displayVal = displayVal.substring(0, maxTweetLength - 3) + '...';
        }

        tweetTextarea.value = displayVal;
        updateCharCounter();
        tweetModal.classList.add('active');
        tweetTextarea.focus();
    }

    function closeTweetModal() {
        tweetModal.classList.remove('active');
    }

    function updateCharCounter() {
        const textLength = tweetTextarea.value.length;
        const linkLength = currentTweetLink ? 24 : 0;
        const totalLength = textLength + linkLength;
        const remaining = 280 - totalLength;
        
        charCounter.textContent = remaining;
        
        charCounter.className = '';
        if (remaining <= 20 && remaining >= 0) {
            charCounter.classList.add('warning');
        } else if (remaining < 0) {
            charCounter.classList.add('danger');
        }
    }

    tweetTextarea.addEventListener('input', updateCharCounter);
    closeModalBtn.addEventListener('click', closeTweetModal);
    cancelTweetBtn.addEventListener('click', closeTweetModal);
    
    sendTweetBtn.addEventListener('click', () => {
        const tweetText = tweetTextarea.value;
        const url = new URL('https://twitter.com/intent/tweet');
        url.searchParams.set('text', tweetText);
        if (currentTweetLink) {
            url.searchParams.set('url', currentTweetLink);
        }
        
        // Open X/Twitter intent in new tab
        window.open(url.toString(), '_blank', 'noopener,noreferrer');
        closeTweetModal();
    });

    // 7. Text Selection Listening for "Tweet Selection"
    document.addEventListener('mouseup', handleTextSelection);
    document.addEventListener('keyup', handleTextSelection);

    function handleTextSelection() {
        const selection = window.getSelection();
        const selectedText = selection.toString().trim();

        if (selectedText.length > 0) {
            // Ensure the selection is inside the feed container
            const range = selection.getRangeAt(0);
            const commonAncestor = range.commonAncestorContainer;
            const isInsideFeed = feedContainer.contains(commonAncestor.nodeType === 1 ? commonAncestor : commonAncestor.parentNode);

            if (isInsideFeed) {
                selectedTextForTweet = selectedText;
                
                // Get coordinates of the selection to position the button
                const rect = range.getBoundingClientRect();
                
                floatingTweetBtn.style.display = 'inline-flex';
                // Position above the center of selection
                floatingTweetBtn.style.left = `${rect.left + window.scrollX + (rect.width / 2) - (floatingTweetBtn.offsetWidth / 2)}px`;
                floatingTweetBtn.style.top = `${rect.top + window.scrollY - 40}px`;
                return;
            }
        }
        
        // Hide if no selection or not inside feed
        floatingTweetBtn.style.display = 'none';
    }

    floatingTweetBtn.addEventListener('mousedown', (e) => {
        // Prevent loss of selection
        e.preventDefault();
    });

    floatingTweetBtn.addEventListener('click', () => {
        if (selectedTextForTweet) {
            // Find active link of closest card, if possible
            const selection = window.getSelection();
            let link = 'https://docs.cloud.google.com/bigquery/docs/release-notes';
            if (selection.rangeCount > 0) {
                const node = selection.getRangeAt(0).startContainer;
                const card = node.nodeType === 1 ? node.closest('.card') : node.parentNode.closest('.card');
                if (card) {
                    const tweetBtn = card.querySelector('.tweet-btn-icon');
                    if (tweetBtn && tweetBtn.dataset.link) {
                        link = tweetBtn.dataset.link;
                    }
                }
            }
            
            const tweetText = `"${selectedTextForTweet}"`;
            openTweetModal(tweetText, link);
            floatingTweetBtn.style.display = 'none';
        }
    });

    // Hide floating button on scroll
    window.addEventListener('scroll', () => {
        floatingTweetBtn.style.display = 'none';
    });

    // 8. Search Input Handling
    searchInput.addEventListener('input', (e) => {
        searchQuery = e.target.value;
        renderFeed();
        updateStatusBar({ last_updated: Date.now() / 1000 });
    });

    // 9. Manual Sync Trigger
    refreshBtn.addEventListener('click', () => {
        fetchReleaseNotes(true);
    });

    // Initial Fetch
    fetchReleaseNotes();
});
