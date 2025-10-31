// Background service worker for EndTime extension
// Handles state management and communication

chrome.runtime.onInstalled.addListener(() => {
  // Set default values
  chrome.storage.local.set({
    enabled: true,
    timeFormat: '24hr',
    blockedDomains: []
  });
});
