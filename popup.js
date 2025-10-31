document.addEventListener('DOMContentLoaded', async () => {
  // Load current settings
  const result = await chrome.storage.local.get(['enabled', 'timeFormat', 'blockedDomains']);
  
  const enabled = result.enabled !== false;
  const timeFormat = result.timeFormat || '24hr';
  const blockedDomains = result.blockedDomains || [];

  // Set initial values
  document.getElementById('toggleEnabled').checked = enabled;
  document.querySelector(`input[name="timeFormat"][value="${timeFormat}"]`).checked = true;

  // Render domain list
  function renderDomainList() {
    const domainList = document.getElementById('domainList');
    
    if (blockedDomains.length === 0) {
      domainList.innerHTML = '<div class="empty-state">No blocked domains</div>';
      return;
    }

    domainList.innerHTML = blockedDomains.map(domain => `
      <div class="domain-item">
        <span class="domain-text">${domain}</span>
        <button class="btn btn-danger remove-domain" data-domain="${domain}">Remove</button>
      </div>
    `).join('');

    // Add remove handlers
    domainList.querySelectorAll('.remove-domain').forEach(btn => {
      btn.addEventListener('click', () => {
        const domain = btn.dataset.domain;
        const index = blockedDomains.indexOf(domain);
        if (index > -1) {
          blockedDomains.splice(index, 1);
          chrome.storage.local.set({ blockedDomains });
          renderDomainList();
        }
      });
    });
  }

  renderDomainList();

  // Add domain handler
  document.getElementById('addDomainBtn').addEventListener('click', () => {
    const input = document.getElementById('domainInput');
    const domain = input.value.trim().toLowerCase();
    
    if (!domain) return;
    
    // Basic validation
    if (!/^([a-z0-9]+(-[a-z0-9]+)*\.)+[a-z]{2,}$/i.test(domain) && domain !== 'localhost') {
      alert('Please enter a valid domain (e.g., example.com or subdomain.example.com)');
      return;
    }

    if (!blockedDomains.includes(domain)) {
      blockedDomains.push(domain);
      chrome.storage.local.set({ blockedDomains });
      renderDomainList();
      input.value = '';
    }
  });

  // Enter key support
  document.getElementById('domainInput').addEventListener('keypress', (e) => {
    if (e.key === 'Enter') {
      document.getElementById('addDomainBtn').click();
    }
  });

  // Get current tab domain
  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    if (tabs[0]?.url) {
      try {
        const url = new URL(tabs[0].url);
        const currentDomain = url.hostname;
        
        // Show current domain
        const currentDomainValue = document.getElementById('currentDomainValue');
        if (currentDomainValue) {
          currentDomainValue.textContent = currentDomain;
        }

        // Block current domain handler
        document.getElementById('blockCurrentBtn').addEventListener('click', () => {
          if (!blockedDomains.includes(currentDomain)) {
            blockedDomains.push(currentDomain);
            chrome.storage.local.set({ blockedDomains });
            renderDomainList();
          }
        });
      } catch (e) {
        const currentDomainSection = document.getElementById('currentDomain');
        if (currentDomainSection) {
          currentDomainSection.style.display = 'none';
        }
      }
    }
  });

  // Time format handler
  document.querySelectorAll('input[name="timeFormat"]').forEach(radio => {
    radio.addEventListener('change', (e) => {
      chrome.storage.local.set({ timeFormat: e.target.value });
    });
  });

  // Toggle enabled handler
  document.getElementById('toggleEnabled').addEventListener('change', (e) => {
    chrome.storage.local.set({ enabled: e.target.checked });
  });

  // Reset hidden videos handler
  document.getElementById('resetHiddenBtn').addEventListener('click', () => {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      chrome.tabs.sendMessage(tabs[0].id, { action: 'resetHidden' });
    });
  });
});
