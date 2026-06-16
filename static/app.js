// Global State
let updatesData = [];
let simulatedTweets = [];
let activeCategory = 'all';
let currentSort = 'newest';
let searchQuery = '';

// DOM Elements
const updatesStream = document.getElementById('updatesStream');
const refreshBtn = document.getElementById('refreshBtn');
const syncStatus = document.getElementById('syncStatus');
const lastSyncTime = document.getElementById('lastSyncTime');
const searchInput = document.getElementById('searchInput');
const searchClearBtn = document.getElementById('searchClearBtn');
const categoryFilters = document.getElementById('categoryFilters');
const sortSelect = document.getElementById('sortSelect');
const feedTitle = document.getElementById('feedTitle');
const feedCountBadge = document.getElementById('feedCountBadge');
const activeFiltersRow = document.getElementById('activeFiltersRow');
const activeFilterVal = document.getElementById('activeFilterVal');
const clearFiltersLink = document.getElementById('clearFiltersLink');

// Stats Elements
const statTotal = document.getElementById('statTotal');
const statFeatures = document.getElementById('statFeatures');
const statIssues = document.getElementById('statIssues');
const statOthers = document.getElementById('statOthers');

// Timeline Elements
const tweetsTimeline = document.getElementById('tweetsTimeline');

// Modal Elements
const tweetModal = document.getElementById('tweetModal');
const closeModalBtn = document.getElementById('closeModalBtn');
const previewBadge = document.getElementById('previewBadge');
const previewDate = document.getElementById('previewDate');
const previewText = document.getElementById('previewText');
const tweetTextarea = document.getElementById('tweetTextarea');
const charCount = document.getElementById('charCount');
const simulateTweetBtn = document.getElementById('simulateTweetBtn');
const postTweetBtn = document.getElementById('postTweetBtn');
const progressRingCircle = document.querySelector('.progress-ring__circle');

// Toast Container
const toastContainer = document.getElementById('toastContainer');

// State for currently composing update
let activeUpdate = null;

// Progress Ring Configuration
let ringCircumference = 0;
if (progressRingCircle) {
    const ringRadius = progressRingCircle.r.baseVal.value;
    ringCircumference = ringRadius * 2 * Math.PI;
    progressRingCircle.style.strokeDasharray = `${ringCircumference} ${ringCircumference}`;
    progressRingCircle.style.strokeDashoffset = ringCircumference;
}

// Initialization
document.addEventListener('DOMContentLoaded', () => {
    fetchUpdates(false);
    fetchSimulatedTweets();
    setupEventListeners();
});

// Event Listeners Setup
function setupEventListeners() {
    // Refresh Button
    refreshBtn.addEventListener('click', () => fetchUpdates(true));

    // Search Input
    searchInput.addEventListener('input', (e) => {
        searchQuery = e.target.value.trim().toLowerCase();
        searchClearBtn.style.display = searchQuery ? 'block' : 'none';
        filterAndRenderUpdates();
    });

    // Clear Search Button
    searchClearBtn.addEventListener('click', () => {
        searchInput.value = '';
        searchQuery = '';
        searchClearBtn.style.display = 'none';
        filterAndRenderUpdates();
        searchInput.focus();
    });

    // Category Tags
    categoryFilters.addEventListener('click', (e) => {
        const btn = e.target.closest('.tag-btn');
        if (!btn) return;

        // Toggle Active Class
        categoryFilters.querySelectorAll('.tag-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');

        activeCategory = btn.dataset.category;
        filterAndRenderUpdates();
    });

    // Sort Select
    sortSelect.addEventListener('change', (e) => {
        currentSort = e.target.value;
        filterAndRenderUpdates();
    });

    // Clear Filter Link
    clearFiltersLink.addEventListener('click', () => {
        // Reset category filter
        categoryFilters.querySelectorAll('.tag-btn').forEach(b => b.classList.remove('active'));
        categoryFilters.querySelector('[data-category="all"]').classList.add('active');
        activeCategory = 'all';

        // Reset search
        searchInput.value = '';
        searchQuery = '';
        searchClearBtn.style.display = 'none';

        filterAndRenderUpdates();
    });

    // Modal Events
    closeModalBtn.addEventListener('click', closeTweetComposer);
    
    // Close modal on clicking outside the card
    tweetModal.addEventListener('click', (e) => {
        if (e.target === tweetModal) {
            closeTweetComposer();
        }
    });

    // Textarea character count update
    tweetTextarea.addEventListener('input', updateCharCount);

    // Simulate Post Button
    simulateTweetBtn.addEventListener('click', handleSimulateTweet);

    // Post to X Button
    postTweetBtn.addEventListener('click', handleRealTweet);
}

// API Calls
async function fetchUpdates(forceRefresh = false) {
    try {
        setLoadingState(true);
        const url = `/api/updates?refresh=${forceRefresh}`;
        const response = await fetch(url);
        const data = await response.json();

        if (data.success) {
            updatesData = data.updates;
            lastSyncTime.textContent = data.cached_at || 'Just Now';
            
            // Render
            filterAndRenderUpdates();
            calculateAndRenderStats();
            
            if (forceRefresh) {
                showToast('Feed refreshed successfully from BigQuery!', 'success');
            }
        } else {
            showToast(`Error: ${data.error}`, 'error');
            renderErrorState(data.error);
        }
    } catch (error) {
        console.error('Fetch error:', error);
        showToast('Failed to connect to the server.', 'error');
        renderErrorState(error.message);
    } finally {
        setLoadingState(false);
    }
}

async function fetchSimulatedTweets() {
    try {
        const response = await fetch('/api/tweets');
        const data = await response.json();
        if (data.success) {
            simulatedTweets = data.tweets;
            renderTweetsTimeline();
        }
    } catch (error) {
        console.error('Error fetching simulated tweets:', error);
    }
}

// UI State Management
function setLoadingState(isLoading) {
    if (isLoading) {
        refreshBtn.classList.add('loading');
        refreshBtn.disabled = true;
        refreshBtn.querySelector('span').textContent = 'Syncing...';
        syncStatus.querySelector('.status-dot').className = 'status-dot loading';
        
        // Show skeletons if no items currently loaded
        if (updatesData.length === 0) {
            updatesStream.innerHTML = `
                <div class="skeleton-card card">
                    <div class="skeleton-header"><div class="skeleton-badge"></div><div class="skeleton-date"></div></div>
                    <div class="skeleton-line full"></div><div class="skeleton-line three-quarters"></div><div class="skeleton-footer"></div>
                </div>
                <div class="skeleton-card card">
                    <div class="skeleton-header"><div class="skeleton-badge"></div><div class="skeleton-date"></div></div>
                    <div class="skeleton-line full"></div><div class="skeleton-line three-quarters"></div><div class="skeleton-footer"></div>
                </div>
            `;
        }
    } else {
        refreshBtn.classList.remove('loading');
        refreshBtn.disabled = false;
        refreshBtn.querySelector('span').textContent = 'Refresh Feed';
        syncStatus.querySelector('.status-dot').className = 'status-dot green';
    }
}

function renderErrorState(errorMsg) {
    updatesStream.innerHTML = `
        <div class="card" style="text-align: center; padding: 40px; border-color: var(--badge-issue-border);">
            <div style="font-size: 48px; margin-bottom: 15px;">⚠️</div>
            <h3 style="margin-bottom: 10px; color: var(--badge-issue-text);">Failed to load updates</h3>
            <p style="color: var(--text-muted); font-size: 14px; margin-bottom: 20px;">${errorMsg || 'An unexpected error occurred while fetching the release notes RSS feed.'}</p>
            <button class="btn btn-secondary" onclick="fetchUpdates(true)">Try Again</button>
        </div>
    `;
}

// Logic: Filters & Rendering
function filterAndRenderUpdates() {
    let filtered = [...updatesData];

    // 1. Search Query Filter
    if (searchQuery) {
        filtered = filtered.filter(item => {
            return item.content_plain.toLowerCase().includes(searchQuery) ||
                   item.type.toLowerCase().includes(searchQuery) ||
                   item.date.toLowerCase().includes(searchQuery);
        });
    }

    // 2. Category Filter
    if (activeCategory !== 'all') {
        filtered = filtered.filter(item => item.type.toLowerCase() === activeCategory.toLowerCase());
    }

    // 3. Sorting
    filtered.sort((a, b) => {
        // Fallback sorting based on index if dates are identical
        const dateA = new Date(a.updated_raw || a.date);
        const dateB = new Date(b.updated_raw || b.date);
        
        if (currentSort === 'newest') {
            return dateB - dateA;
        } else {
            return dateA - dateB;
        }
    });

    // Update Headings and Counter
    feedCountBadge.textContent = `${filtered.length} update${filtered.length === 1 ? '' : 's'}`;
    
    let activeFilterDesc = [];
    if (activeCategory !== 'all') activeFilterDesc.push(`Category: ${activeCategory}`);
    if (searchQuery) activeFilterDesc.push(`Search: "${searchQuery}"`);
    
    if (activeFilterDesc.length > 0) {
        activeFiltersRow.style.display = 'flex';
        activeFilterVal.textContent = activeFilterDesc.join(' | ');
        feedTitle.textContent = 'Filtered Updates';
    } else {
        activeFiltersRow.style.display = 'none';
        feedTitle.textContent = 'All Releases';
    }

    // Render updates list
    if (filtered.length === 0) {
        updatesStream.innerHTML = `
            <div class="card" style="text-align: center; padding: 40px; color: var(--text-muted);">
                <div style="font-size: 32px; margin-bottom: 10px;">🔍</div>
                <h3>No updates match your criteria</h3>
                <p style="font-size: 13px; margin-top: 5px;">Try clearing filters or search terms.</p>
            </div>
        `;
        return;
    }

    updatesStream.innerHTML = filtered.map(item => {
        const categoryClass = item.type.toLowerCase();
        
        return `
            <article class="card update-card ${categoryClass}" id="${item.id}">
                <div class="card-top">
                    <span class="badge ${categoryClass}">${item.type}</span>
                    <span class="card-date">
                        <svg viewBox="0 0 24 24" width="14" height="14" stroke="currentColor" stroke-width="2" fill="none">
                            <rect x="3" y="4" width="18" height="18" rx="2" ry="2"/>
                            <line x1="16" y1="2" x2="16" y2="6"/>
                            <line x1="8" y1="2" x2="8" y2="6"/>
                            <line x1="3" y1="10" x2="21" y2="10"/>
                        </svg>
                        ${item.date}
                    </span>
                </div>
                
                <div class="card-body">
                    ${item.content_html}
                </div>
                
                <div class="card-footer">
                    <a href="${item.link}" target="_blank" rel="noopener noreferrer" class="card-link">
                        <span>Official Release Notes</span>
                        <svg viewBox="0 0 24 24" width="12" height="12" stroke="currentColor" stroke-width="2.5" fill="none">
                            <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6M15 3h6v6M10 14L21 3"/>
                        </svg>
                    </a>
                    
                    <button class="btn btn-secondary btn-tweet-action" onclick="openTweetComposer('${item.id}')">
                        <svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor">
                            <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/>
                        </svg>
                        <span>Tweet Update</span>
                    </button>
                </div>
            </article>
        `;
    }).join('');
}

// Logic: Statistics calculation
function calculateAndRenderStats() {
    statTotal.textContent = updatesData.length;
    
    const features = updatesData.filter(item => item.type.toLowerCase() === 'feature').length;
    const issues = updatesData.filter(item => item.type.toLowerCase() === 'issue').length;
    const others = updatesData.length - features - issues;
    
    statFeatures.textContent = features;
    statIssues.textContent = issues;
    statOthers.textContent = others;
}

// Logic: Render Simulated Timeline
function renderTweetsTimeline() {
    if (simulatedTweets.length === 0) {
        tweetsTimeline.innerHTML = `
            <div class="timeline-empty">
                <svg viewBox="0 0 24 24" width="36" height="36" stroke="var(--text-muted)" stroke-width="1.5" fill="none">
                    <path d="M23 3a10.9 10.9 0 0 1-3.14 1.53 4.48 4.48 0 0 0-7.86 3v1A10.66 10.66 0 0 1 3 4s-4 9 5 13a11.64 11.64 0 0 1-7 2c9 5 20 0 20-11.5a4.5 4.5 0 0 0-.08-.83A7.72 7.72 0 0 0 23 3z"/>
                </svg>
                <p>No simulated tweets yet. Select a release note and tweet it to fill this timeline!</p>
            </div>
        `;
        return;
    }

    tweetsTimeline.innerHTML = simulatedTweets.map(tweet => {
        return `
            <div class="sim-tweet-card">
                <div class="sim-tweet-avatar">BQ</div>
                <div class="sim-tweet-content">
                    <div class="sim-tweet-header">
                        <span class="sim-tweet-name">BigQuery Dev</span>
                        <span class="sim-tweet-handle">@BigQueryDev</span>
                        <span class="sim-tweet-dot">•</span>
                        <span class="sim-tweet-time" title="${tweet.timestamp}">${formatTweetTime(tweet.timestamp)}</span>
                    </div>
                    <div class="sim-tweet-text">${escapeHTML(tweet.text)}</div>
                    
                    <div class="sim-tweet-meta-ref">
                        <span>#${tweet.update_type} (${tweet.update_date})</span>
                    </div>
                    
                    <div class="sim-tweet-actions-ui">
                        <div class="sim-tweet-act">
                            <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2">
                                <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 1 1-7.6-14h.1c2 0 3.8.8 5.2 2.2L22 7v5h-5.2l2.3-2.3a5.5 5.5 0 0 0-8.1-1.2A5.5 5.5 0 1 0 15 15.5H21"/>
                            </svg>
                            <span>1</span>
                        </div>
                        <div class="sim-tweet-act">
                            <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2">
                                <path d="M17 2.1l4 4-4 4M3 21.9l-4-4 4-4M21 6.1H7a4 4 0 0 0-4 4v2M3 17.9h14a4 4 0 0 0 4-4v-2"/>
                            </svg>
                            <span>3</span>
                        </div>
                        <div class="sim-tweet-act" style="color: #f91880;">
                            <svg viewBox="0 0 24 24" width="12" height="12" fill="currentColor">
                                <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/>
                            </svg>
                            <span>8</span>
                        </div>
                    </div>
                </div>
            </div>
        `;
    }).join('');
}

// Tweet Composer Modal Controls
function openTweetComposer(updateId) {
    const update = updatesData.find(item => item.id === updateId);
    if (!update) return;

    activeUpdate = update;

    // Prefill preview referenced update
    previewBadge.className = `badge ${update.type.toLowerCase()}`;
    previewBadge.textContent = update.type;
    previewDate.textContent = update.date;
    previewText.textContent = update.content_plain;

    // Compose draft tweet
    const hashtags = `#BigQuery #GoogleCloud`;
    const header = `BigQuery Update (${update.date}) - [${update.type}]:`;
    const link = update.link;
    
    // Max length for X tweet is 280
    // Header length + link length (X wraps all links to 23 chars!) + hashtags + spacing
    const wrappedLinkLength = 23;
    const spacingAndMetaLength = header.length + 4 + wrappedLinkLength + hashtags.length + 15; // approximate buffer
    const maxSnippetLength = 280 - spacingAndMetaLength;

    let snippet = update.content_plain;
    if (snippet.length > maxSnippetLength) {
        snippet = snippet.substring(0, maxSnippetLength - 3) + '...';
    }

    const draftText = `${header}\n\n"${snippet}"\n\nRead more: ${link}\n${hashtags}`;
    
    tweetTextarea.value = draftText;
    tweetModal.classList.add('active');
    tweetTextarea.focus();
    
    updateCharCount();
}

function closeTweetComposer() {
    tweetModal.classList.remove('active');
    activeUpdate = null;
}

function updateCharCount() {
    const text = tweetTextarea.value;
    const textLength = calculateXLength(text);
    charCount.textContent = `${textLength} / 280`;

    // Visual feedback
    if (textLength > 280) {
        charCount.className = 'char-count-text danger';
        postTweetBtn.disabled = true;
        simulateTweetBtn.disabled = true;
    } else if (textLength > 260) {
        charCount.className = 'char-count-text warning';
        postTweetBtn.disabled = false;
        simulateTweetBtn.disabled = false;
    } else {
        charCount.className = 'char-count-text';
        postTweetBtn.disabled = false;
        simulateTweetBtn.disabled = false;
    }

    // Progress Ring draw
    if (progressRingCircle && ringCircumference) {
        const percent = Math.min(100, (textLength / 280) * 100);
        const offset = ringCircumference - (percent / 100) * ringCircumference;
        progressRingCircle.style.strokeDashoffset = offset;
        
        if (textLength > 280) {
            progressRingCircle.style.stroke = '#ef4444';
        } else if (textLength > 260) {
            progressRingCircle.style.stroke = '#fbbf24';
        } else {
            progressRingCircle.style.stroke = 'var(--color-accent-x)';
        }
    }
}

// X/Twitter counts links as exactly 23 characters
function calculateXLength(text) {
    const urlRegex = /https?:\/\/[^\s]+/g;
    const urls = text.match(urlRegex) || [];
    
    let length = text.replace(urlRegex, '').length;
    length += urls.length * 23;
    
    return length;
}

// Handle Tweet Post simulation
async function handleSimulateTweet() {
    const text = tweetTextarea.value.trim();
    if (!text || !activeUpdate) return;

    try {
        simulateTweetBtn.disabled = true;
        simulateTweetBtn.textContent = 'Simulating...';

        const response = await fetch('/api/tweets', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                text: text,
                update_id: activeUpdate.id,
                update_type: activeUpdate.type,
                update_date: activeUpdate.date
            })
        });

        const data = await response.json();
        if (data.success) {
            simulatedTweets = data.tweets;
            renderTweetsTimeline();
            showToast('Tweet successfully simulated and added to the timeline!', 'success');
            closeTweetComposer();
        } else {
            showToast(`Simulation failed: ${data.error}`, 'error');
        }
    } catch (error) {
        console.error('Error simulating tweet:', error);
        showToast('Server connection failed.', 'error');
    } finally {
        simulateTweetBtn.disabled = false;
        simulateTweetBtn.textContent = 'Simulate Post';
    }
}

// Handle Tweet Post via Real Web Intent (opens X tab)
function handleRealTweet() {
    const text = tweetTextarea.value.trim();
    if (!text || !activeUpdate) return;

    // Log it as simulated first so it records in timeline
    handleSimulateTweetSilently(text);

    // Open X Share Intent
    const encodedText = encodeURIComponent(text);
    const intentUrl = `https://twitter.com/intent/tweet?text=${encodedText}`;
    window.open(intentUrl, '_blank', 'noopener,noreferrer');
}

// Log a simulated tweet without closing UI immediately (for direct post buttons)
async function handleSimulateTweetSilently(text) {
    if (!activeUpdate) return;
    try {
        const response = await fetch('/api/tweets', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                text: text,
                update_id: activeUpdate.id,
                update_type: activeUpdate.type,
                update_date: activeUpdate.date
            })
        });
        const data = await response.json();
        if (data.success) {
            simulatedTweets = data.tweets;
            renderTweetsTimeline();
        }
    } catch (e) {
        console.error('Silent simulation log failed:', e);
    }
}

// Toasts UI
function showToast(msg, type = 'info') {
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    
    let icon = 'ℹ️';
    if (type === 'success') icon = '✅';
    if (type === 'error') icon = '❌';

    toast.innerHTML = `
        <span class="toast-icon">${icon}</span>
        <span class="toast-msg">${msg}</span>
        <button class="toast-close">&times;</button>
    `;

    toastContainer.appendChild(toast);

    // Click to close
    toast.querySelector('.toast-close').addEventListener('click', () => {
        removeToast(toast);
    });

    // Auto dismiss
    setTimeout(() => {
        removeToast(toast);
    }, 4500);
}

function removeToast(toast) {
    toast.classList.add('fade-out');
    toast.addEventListener('animationend', () => {
        if (toast.parentNode) {
            toast.parentNode.removeChild(toast);
        }
    });
}

// Utility functions
function formatTweetTime(dateStr) {
    // Basic date parsing and relative display (simplified)
    try {
        const date = new Date(dateStr);
        const now = new Date();
        const diffMs = now - date;
        const diffMins = Math.floor(diffMs / 60000);
        
        if (diffMins < 1) return 'Just now';
        if (diffMins < 60) return `${diffMins}m ago`;
        
        const diffHours = Math.floor(diffMins / 60);
        if (diffHours < 24) return `${diffHours}h ago`;
        
        // Return shorthand date e.g. Jun 15
        return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    } catch (e) {
        return dateStr;
    }
}

function escapeHTML(str) {
    return str
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}
