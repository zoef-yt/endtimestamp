(function () {
  'use strict';

  let videoElements = new Map();
  let observers = new Map();
  let endTimeDisplays = new Map();
  let updateInterval = null;
  let isEnabled = true;
  let timeFormat = '24hr';
  let blockedDomains = new Set();
  let updatePending = new Set();
  let position = { top: null, right: null, bottom: null, left: null };
  let hideTimeout = null;
  let isDragging = false;

  // Load settings from storage
  async function loadSettings() {
    const result = await chrome.storage.local.get(['enabled', 'timeFormat', 'blockedDomains', 'position']);
    isEnabled = result.enabled !== false;
    timeFormat = result.timeFormat || '24hr';
    blockedDomains = new Set(result.blockedDomains || []);
    if (result.position) {
      position = result.position;
    }
  }

  // Save position to storage
  async function savePosition(pos) {
    position = pos;
    await chrome.storage.local.set({ position: pos });
  }

  // Check if current domain is blocked
  function isDomainBlocked() {
    const hostname = window.location.hostname;
    if (blockedDomains.has(hostname)) return true;

    const parts = hostname.split('.');
    for (let i = 0; i < parts.length; i++) {
      const domain = parts.slice(i).join('.');
      if (blockedDomains.has(domain)) return true;
    }

    return false;
  }

  // Format time for display
  function formatEndTime(endTime) {
    const date = new Date(endTime);

    if (timeFormat === '12hr') {
      let hours = date.getHours();
      const minutes = date.getMinutes();
      const ampm = hours >= 12 ? 'PM' : 'AM';
      hours = hours % 12;
      hours = hours ? hours : 12;
      const mins = minutes.toString().padStart(2, '0');
      return `${hours}:${mins} ${ampm}`;
    } else {
      const hours = date.getHours().toString().padStart(2, '0');
      const minutes = date.getMinutes().toString().padStart(2, '0');
      return `${hours}:${minutes}`;
    }
  }

  // Calculate end time for a video
  function calculateEndTime(video) {
    if (!video || video.paused || video.ended) return null;

    const currentTime = video.currentTime;
    const duration = video.duration;
    const playbackRate = video.playbackRate || 1;

    if (!Number.isFinite(duration) || !Number.isFinite(currentTime)) return null;

    const remainingTime = (duration - currentTime) / playbackRate;
    const endTime = Date.now() + (remainingTime * 1000);

    return endTime;
  }

  // Show display
  function showDisplay(display) {
    if (hideTimeout) {
      clearTimeout(hideTimeout);
      hideTimeout = null;
    }
    display.classList.remove('endtime-hidden');
  }

  // Hide display after delay
  function scheduleHide(display) {
    if (hideTimeout) clearTimeout(hideTimeout);
    hideTimeout = setTimeout(() => {
      if (!isDragging) {
        display.classList.add('endtime-hidden');
      }
    }, 1500); // Reduced to 1.5 seconds
  }

  // Find YouTube timestamp container
  function findYouTubeTimeDisplay() {
    const timeDisplay = document.querySelector('.ytp-time-display');
    if (!timeDisplay) return null;
    const timeContents = timeDisplay.querySelector('.ytp-time-contents');
    return timeContents || timeDisplay;
  }

  // Setup drag functionality
  function setupDrag(display, _video) {
    let startX, startY, startLeft, startTop;

    display.addEventListener('mousedown', (e) => {
      if (e.target.classList.contains('endtime-close')) return;

      e.stopPropagation();
      e.preventDefault();

      if (!display.parentElement) return;

      isDragging = true;
      showDisplay(display);

      const rect = display.getBoundingClientRect();
      const containerRect = display.parentElement.getBoundingClientRect();

      startX = e.clientX;
      startY = e.clientY;
      startLeft = rect.left - containerRect.left;
      startTop = rect.top - containerRect.top;

      display.style.cursor = 'grabbing';
      display.style.userSelect = 'none';
    });

    document.addEventListener('mousemove', (e) => {
      if (!isDragging) return;
      if (!display.parentElement) {
        isDragging = false;
        return;
      }

      e.stopPropagation();
      e.preventDefault();

      const containerRect = display.parentElement.getBoundingClientRect();
      const deltaX = e.clientX - startX;
      const deltaY = e.clientY - startY;

      let newLeft = startLeft + deltaX;
      let newTop = startTop + deltaY;

      // Keep within bounds
      const maxLeft = containerRect.width - display.offsetWidth;
      const maxTop = containerRect.height - display.offsetHeight;

      newLeft = Math.max(0, Math.min(newLeft, maxLeft));
      newTop = Math.max(0, Math.min(newTop, maxTop));

      display.style.left = `${newLeft}px`;
      display.style.top = `${newTop}px`;
      display.style.right = 'auto';
      display.style.bottom = 'auto';

      // Save position
      savePosition({
        left: newLeft / containerRect.width,
        top: newTop / containerRect.height,
        right: null,
        bottom: null
      });
    });

    document.addEventListener('mouseup', (e) => {
      if (isDragging) {
        e.stopPropagation();
        isDragging = false;
        if (display.parentElement) {
          display.style.cursor = 'grab';
          display.style.userSelect = '';
          scheduleHide(display);
        }
      }
    });
  }

  // Create or update end time display
  function createEndTimeDisplay(video) {
    if (!video || !isEnabled || isDomainBlocked()) return null;

    let display = endTimeDisplays.get(video);
    const timeContainer = findYouTubeTimeDisplay();

    if (!display) {
      const closeBtn = document.createElement('button');
      closeBtn.className = 'endtime-close';
      closeBtn.innerHTML = '×';
      closeBtn.setAttribute('aria-label', 'Close');
      closeBtn.onclick = (e) => {
        e.stopPropagation();
        e.preventDefault();
        hideDisplay(video);
        video.dataset.endtimeDisabled = 'true';
      };

      // YouTube: inline next to timestamp
      if (timeContainer) {
        display = document.createElement('span');
        display.className = 'endtime-display endtime-youtube';
        display.setAttribute('data-endtime', '');

        display.appendChild(closeBtn);

        const durationEl = timeContainer.querySelector('.ytp-time-duration');
        if (durationEl?.parentElement) {
          durationEl.parentElement.appendChild(display);
        } else {
          timeContainer.appendChild(display);
        }
      } else {
        // Other sites: absolute positioned and draggable
        display = document.createElement('div');
        display.className = 'endtime-display endtime-fallback';
        display.setAttribute('data-endtime', '');
        display.style.cursor = 'grab';

        display.appendChild(closeBtn);

        const videoContainer = video.parentElement || document.body;
        if (videoContainer) {
          const computedStyle = window.getComputedStyle(videoContainer);
          if (computedStyle.position === 'static') {
            videoContainer.style.position = 'relative';
          }
          videoContainer.appendChild(display);

          // Apply saved position or default to top-right
          if (position.left !== null && position.top !== null) {
            const containerRect = videoContainer.getBoundingClientRect();
            display.style.left = `${position.left * containerRect.width}px`;
            display.style.top = `${position.top * containerRect.height}px`;
            display.style.right = 'auto';
            display.style.bottom = 'auto';
          } else {
            display.style.top = '8px';
            display.style.right = '8px';
            display.style.left = 'auto';
            display.style.bottom = 'auto';
          }

          // Enable dragging for non-YouTube
          setupDrag(display, video);
        }
      }

      // Hover to show/hide
      display.addEventListener('mouseenter', () => showDisplay(display));
      display.addEventListener('mouseleave', () => scheduleHide(display));

      if (video.parentElement) {
        video.parentElement.addEventListener('mouseenter', () => showDisplay(display));
        video.parentElement.addEventListener('mouseleave', () => scheduleHide(display));
      }

      endTimeDisplays.set(video, display);
    }

    return display;
  }

  function hideDisplay(video) {
    const display = endTimeDisplays.get(video);
    if (display) {
      display.remove();
      endTimeDisplays.delete(video);
    }
  }

  // Throttled update function
  function updateDisplay(video) {
    if (updatePending.has(video)) return;
    updatePending.add(video);

    requestAnimationFrame(() => {
      updatePending.delete(video);

      if (!video || !isEnabled || isDomainBlocked()) {
        hideDisplay(video);
        return;
      }
      if (video.dataset.endtimeDisabled === 'true') {
        hideDisplay(video);
        return;
      }

      const isPlaying = !video.paused && !video.ended && video.readyState >= 2;

      if (!isPlaying) {
        hideDisplay(video);
        return;
      }

      const endTime = calculateEndTime(video);

      if (!endTime) {
        hideDisplay(video);
        return;
      }

      const display = createEndTimeDisplay(video);
      if (display) {
        const timeText = formatEndTime(endTime);
        let textNode = display.querySelector('.endtime-text');
        if (!textNode) {
          textNode = document.createElement('span');
          textNode.className = 'endtime-text';
          display.appendChild(textNode);
        }

        const isYouTube = display.classList.contains('endtime-youtube');
        textNode.textContent = isYouTube ? ` • Ends ${timeText}` : `Ends at ${timeText}`;
      }
    });
  }

  // Monitor video element
  function monitorVideo(video) {
    if (videoElements.has(video)) return;

    videoElements.set(video, true);

    let lastUpdate = 0;
    const throttledUpdate = () => {
      const now = Date.now();
      if (now - lastUpdate < 100) return;
      lastUpdate = now;
      updateDisplay(video);
    };

    const events = ['play', 'pause', 'ratechange', 'timeupdate', 'loadedmetadata', 'seeked'];
    events.forEach(event => {
      video.addEventListener(event, throttledUpdate, { passive: true });
    });

    video.addEventListener('ended', () => {
      hideDisplay(video);
    }, { passive: true });

    setTimeout(() => {
      updateDisplay(video);
    }, 500);
  }

  // Find and monitor all videos
  function findAndMonitorVideos() {
    const videos = document.querySelectorAll('video');
    videos.forEach(video => {
      if (!videoElements.has(video)) {
        monitorVideo(video);
      }
    });
  }

  // Optimized MutationObserver
  function setupVideoObserver() {
    const observer = new MutationObserver((mutations) => {
      let hasNewVideo = false;

      for (const mutation of mutations) {
        if (mutation.type === 'childList') {
          for (const node of mutation.addedNodes) {
            if (node.nodeType === 1) {
              if (node.tagName === 'VIDEO') {
                monitorVideo(node);
                hasNewVideo = true;
              } else {
                const videos = node.querySelectorAll?.('video');
                if (videos && videos.length > 0) {
                  for (const video of videos) {
                    monitorVideo(video);
                  }
                  hasNewVideo = true;
                }
              }
            }
          }
        }
      }

      if (hasNewVideo) {
        requestAnimationFrame(() => {
          for (const video of videoElements.keys()) {
            if (!video.paused && !video.ended) {
              updateDisplay(video);
            }
          }
        });
      }
    });

    observer.observe(document.body, {
      childList: true,
      subtree: true
    });

    observers.set(document.body, observer);
  }

  // Main update loop
  function startUpdateLoop() {
    if (updateInterval) return;

    updateInterval = setInterval(() => {
      if (!isEnabled || isDomainBlocked()) {
        for (const video of videoElements.keys()) {
          hideDisplay(video);
        }
        return;
      }

      for (const video of videoElements.keys()) {
        if (!video.paused && !video.ended && video.readyState >= 2) {
          updateDisplay(video);
        }
      }
    }, 2000);
  }

  // Initialize
  async function init() {
    await loadSettings();

    const ready = () => {
      findAndMonitorVideos();
      setupVideoObserver();
      startUpdateLoop();
    };

    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', ready);
    } else {
      setTimeout(ready, 100);
    }

    chrome.storage.onChanged.addListener((_changes, area) => {
      if (area === 'local') {
        loadSettings().then(() => {
          requestAnimationFrame(() => {
            for (const video of videoElements.keys()) {
              updateDisplay(video);
            }
          });
        });
      }
    });

    chrome.runtime.onMessage.addListener((request, _sender, sendResponse) => {
      if (request.action === 'resetHidden') {
        for (const video of videoElements.keys()) {
          delete video.dataset.endtimeDisabled;
          updateDisplay(video);
        }
        sendResponse({ success: true });
      }
    });
  }

  init();
})();
