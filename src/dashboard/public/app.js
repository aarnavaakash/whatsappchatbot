document.addEventListener('DOMContentLoaded', () => {
  // UI Elements
  const connStatusBadge = document.getElementById('conn-status-badge');
  const connStatusText = document.getElementById('conn-status-text');
  const botEnabledToggle = document.getElementById('bot-enabled-toggle');
  const ragEnabledToggle = document.getElementById('rag-enabled-toggle');
  const ragThresholdSlider = document.getElementById('rag-threshold-slider');
  const ragThresholdVal = document.getElementById('rag-threshold-val');
  
  const knowledgeForm = document.getElementById('add-knowledge-form');
  const knowledgeTitleInput = document.getElementById('knowledge-title');
  const knowledgeContentInput = document.getElementById('knowledge-content');
  const knowledgeList = document.getElementById('knowledge-list');
  
  const statMessages = document.getElementById('stat-messages');
  const statContacts = document.getElementById('stat-contacts');
  const statBlacklist = document.getElementById('stat-blacklist');
  const statStatusText = document.getElementById('stat-status-text');
  
  const qrPanel = document.getElementById('qr-panel');
  const qrLoading = document.getElementById('qr-loading');
  const qrDisplay = document.getElementById('qr-display');
  const qrImage = document.getElementById('qr-image');
  const qrSuccess = document.getElementById('qr-success');
  
  const blacklistForm = document.getElementById('add-blacklist-form');
  const blacklistInput = document.getElementById('blacklist-number');
  const blacklistList = document.getElementById('blacklist-list');
  
  const styleForm = document.getElementById('add-style-form');
  const styleContact = document.getElementById('style-contact');
  const styleIncoming = document.getElementById('style-incoming');
  const styleReply = document.getElementById('style-reply');
  const styleTableBody = document.getElementById('style-table-body');
  
  const chatsFeedContainer = document.getElementById('chats-feed-container');
  const btnRefreshChats = document.getElementById('btn-refresh-chats');
  const btnDisconnectWa = document.getElementById('btn-disconnect-wa');

  // API Request helper
  const apiRequest = async (url, options = {}) => {
    try {
      const response = await fetch(url, {
        headers: {
          'Content-Type': 'application/json',
          ...options.headers
        },
        ...options
      });
      
      if (response.status === 401) {
        // basic auth failed or cancelled
        window.location.reload();
        return null;
      }
      
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.error || `HTTP error ${response.status}`);
      }
      
      return await response.json();
    } catch (error) {
      console.error(`API Error on ${url}:`, error);
      return null;
    }
  };

  // Handle connection status data updates
  const handleStatusUpdate = (data) => {
    if (!data) return;
    const { status, qrCode } = data;
    
    // Update badge styling
    connStatusBadge.className = 'connection-status-badge ' + status;
    
    if (status === 'CONNECTED') {
      connStatusText.innerText = 'Connected';
      qrPanel.style.display = 'block';
      qrLoading.style.display = 'none';
      qrDisplay.style.display = 'none';
      qrSuccess.style.display = 'block';
    } else if (status === 'QR_RECEIVED' && qrCode) {
      connStatusText.innerText = 'Scan QR';
      qrPanel.style.display = 'block';
      qrLoading.style.display = 'none';
      qrSuccess.style.display = 'none';
      qrDisplay.style.display = 'block';
      // Use qrserver api to render QR code image from raw string
      qrImage.src = `https://api.qrserver.com/v1/create-qr-code/?size=250x250&data=${encodeURIComponent(qrCode)}`;
    } else if (status === 'INITIALIZING') {
      connStatusText.innerText = 'Initializing';
      qrPanel.style.display = 'block';
      qrLoading.style.display = 'block';
      qrLoading.querySelector('p').innerText = 'Initializing WhatsApp Service...';
      qrDisplay.style.display = 'none';
      qrSuccess.style.display = 'none';
    } else {
      connStatusText.innerText = 'Disconnected';
      qrPanel.style.display = 'block';
      qrLoading.style.display = 'block';
      qrLoading.querySelector('p').innerText = 'WhatsApp client disconnected. Starting session...';
      qrDisplay.style.display = 'none';
      qrSuccess.style.display = 'none';
    }
  };

  // Fetch status directly (for initial load)
  const updateStatus = async () => {
    const data = await apiRequest('/api/status');
    if (data) handleStatusUpdate(data);
  };

  // Handle system statistics updates
  const handleStatsUpdate = (data) => {
    if (!data) return;
    statMessages.innerText = data.totalMessagesProcessed;
    statContacts.innerText = data.totalContacts;
    statBlacklist.innerText = data.blacklistCount;
    
    botEnabledToggle.checked = data.botEnabled;
    ragEnabledToggle.checked = data.ragEnabled;
    if (data.ragThreshold !== undefined) {
      ragThresholdSlider.value = data.ragThreshold;
      ragThresholdVal.innerText = Number(data.ragThreshold).toFixed(2);
    }
    statStatusText.innerText = data.botEnabled ? (data.ragEnabled ? 'Active (RAG)' : 'Active') : 'Disabled';
    statStatusText.className = data.botEnabled ? 'text-emerald' : 'text-rose';
  };

  // Fetch stats directly
  const updateStats = async () => {
    const data = await apiRequest('/api/stats');
    if (data) handleStatsUpdate(data);
  };

  // Handle bot toggle switch changes
  botEnabledToggle.addEventListener('change', async () => {
    const status = botEnabledToggle.checked;
    const result = await apiRequest('/api/settings', {
      method: 'POST',
      body: JSON.stringify({ botEnabled: status })
    });
    
    if (result) {
      statStatusText.innerText = result.botEnabled ? (result.ragEnabled ? 'Active (RAG)' : 'Active') : 'Disabled';
      statStatusText.className = result.botEnabled ? 'text-emerald' : 'text-rose';
      updateStats();
    } else {
      // revert switch on error
      botEnabledToggle.checked = !status;
    }
  });

  // Handle RAG toggle switch changes
  ragEnabledToggle.addEventListener('change', async () => {
    const status = ragEnabledToggle.checked;
    const result = await apiRequest('/api/settings', {
      method: 'POST',
      body: JSON.stringify({ ragEnabled: status })
    });
    
    if (result) {
      updateStats();
    } else {
      ragEnabledToggle.checked = !status;
    }
  });

  // Handle RAG threshold slider changes
  ragThresholdSlider.addEventListener('input', (e) => {
    ragThresholdVal.innerText = Number(e.target.value).toFixed(2);
  });

  ragThresholdSlider.addEventListener('change', async (e) => {
    const threshold = parseFloat(e.target.value);
    await apiRequest('/api/settings', {
      method: 'POST',
      body: JSON.stringify({ ragThreshold: threshold })
    });
    updateStats();
  });

  // Knowledge Base CRUD
  const updateKnowledge = async () => {
    const data = await apiRequest('/api/knowledge');
    if (!data || !data.knowledge) return;
    
    knowledgeList.innerHTML = '';
    
    if (data.knowledge.length === 0) {
      knowledgeList.innerHTML = '<li class="empty-list">No knowledge base items added</li>';
      return;
    }
    
    data.knowledge.forEach(item => {
      const li = document.createElement('li');
      li.className = 'knowledge-item';
      const dateStr = new Date(item.createdAt).toLocaleString();
      li.innerHTML = `
        <div class="knowledge-item-header">
          <span class="knowledge-item-title">${item.title}</span>
          <button class="btn-delete-icon btn-delete-knowledge" data-id="${item._id}" title="Delete knowledge item">
            <i class="fa-solid fa-trash-can"></i>
          </button>
        </div>
        <div class="knowledge-item-content">${item.content}</div>
        <span class="knowledge-item-date">${dateStr}</span>
      `;
      knowledgeList.appendChild(li);
    });

    // Add delete listeners
    knowledgeList.querySelectorAll('.btn-delete-knowledge').forEach(btn => {
      btn.addEventListener('click', async (e) => {
        const id = e.currentTarget.getAttribute('data-id');
        if (confirm('Are you sure you want to delete this knowledge passage?')) {
          const res = await apiRequest(`/api/knowledge/${id}`, {
            method: 'DELETE'
          });
          if (res) {
            updateKnowledge();
            updateStats();
          }
        }
      });
    });
  };

  knowledgeForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const title = knowledgeTitleInput.value.trim();
    const content = knowledgeContentInput.value.trim();
    if (!title || !content) return;

    // Show visual loading status on button
    const submitBtn = knowledgeForm.querySelector('button[type="submit"]');
    const origText = submitBtn.innerHTML;
    submitBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Generating Embedding...';
    submitBtn.disabled = true;

    try {
      const res = await apiRequest('/api/knowledge', {
        method: 'POST',
        body: JSON.stringify({ title, content })
      });

      if (res) {
        knowledgeTitleInput.value = '';
        knowledgeContentInput.value = '';
        updateKnowledge();
        updateStats();
      }
    } finally {
      submitBtn.innerHTML = origText;
      submitBtn.disabled = false;
    }
  });

  // Blacklist CRUD
  const updateBlacklist = async () => {
    const data = await apiRequest('/api/blacklist');
    if (!data || !data.blacklist) return;
    
    blacklistList.innerHTML = '';
    
    if (data.blacklist.length === 0) {
      blacklistList.innerHTML = '<li class="empty-list">No blacklisted contacts</li>';
      return;
    }
    
    data.blacklist.forEach(number => {
      const li = document.createElement('li');
      li.innerHTML = `
        <span class="cell-contact">${number}</span>
        <button class="btn-delete-icon" data-num="${number}" title="Unblock contact">
          <i class="fa-solid fa-trash-can"></i>
        </button>
      `;
      blacklistList.appendChild(li);
    });

    // Add event listeners to delete buttons
    blacklistList.querySelectorAll('.btn-delete-icon').forEach(btn => {
      btn.addEventListener('click', async (e) => {
        const contactNumber = e.currentTarget.getAttribute('data-num');
        if (confirm(`Are you sure you want to unblock ${contactNumber}?`)) {
          const res = await apiRequest('/api/blacklist/remove', {
            method: 'POST',
            body: JSON.stringify({ contactNumber })
          });
          if (res) {
            updateBlacklist();
            updateStats();
          }
        }
      });
    });
  };

  blacklistForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const contactNumber = blacklistInput.value.trim();
    if (!contactNumber) return;

    const res = await apiRequest('/api/blacklist/add', {
      method: 'POST',
      body: JSON.stringify({ contactNumber })
    });

    if (res) {
      blacklistInput.value = '';
      updateBlacklist();
      updateStats();
    }
  });

  // Style Examples CRUD
  const updateStyles = async () => {
    const data = await apiRequest('/api/style');
    if (!data || !data.styles) return;

    styleTableBody.innerHTML = '';

    if (data.styles.length === 0) {
      styleTableBody.innerHTML = `
        <tr>
          <td colspan="4" class="empty-list text-center">No style training data available</td>
        </tr>
      `;
      return;
    }

    data.styles.forEach(style => {
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td class="cell-contact">${style.contact}</td>
        <td>${style.incoming_message}</td>
        <td>${style.akash_reply}</td>
        <td>
          <button class="btn-delete-icon btn-delete-style" data-id="${style._id}" title="Delete training style">
            <i class="fa-solid fa-trash-can"></i>
          </button>
        </td>
      `;
      styleTableBody.appendChild(tr);
    });

    // Add delete listeners
    styleTableBody.querySelectorAll('.btn-delete-style').forEach(btn => {
      btn.addEventListener('click', async (e) => {
        const id = e.currentTarget.getAttribute('data-id');
        if (confirm('Delete this style example?')) {
          const res = await apiRequest(`/api/style/${id}`, {
            method: 'DELETE'
          });
          if (res) {
            updateStyles();
          }
        }
      });
    });
  };

  styleForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const contact = styleContact.value.trim();
    const incoming_message = styleIncoming.value.trim();
    const akash_reply = styleReply.value.trim();

    if (!incoming_message || !akash_reply) return;

    const res = await apiRequest('/api/style', {
      method: 'POST',
      body: JSON.stringify({ contact, incoming_message, akash_reply })
    });

    if (res) {
      styleIncoming.value = '';
      styleReply.value = '';
      styleContact.value = 'default';
      updateStyles();
    }
  });

  // Render a single chat log inside container
  const renderChatLog = (chat, container, appendAtEnd = true) => {
    const timeStr = new Date(chat.timestamp).toLocaleString();
    const sessionDiv = document.createElement('div');
    sessionDiv.className = 'chat-session';
    
    // Separate disclosure from response body for bubble rendering
    const disclosure = "This is an automated assistant responding on Akash's behalf.";
    let plainReply = chat.generatedReply;
    if (plainReply.startsWith(disclosure)) {
      plainReply = plainReply.replace(disclosure, '').trim();
    }

    sessionDiv.innerHTML = `
      <div class="chat-meta">
        <span class="chat-contact-name"><i class="fa-solid fa-user-circle"></i> ${chat.contactName} (${chat.contactId.split('@')[0]})</span>
        <span class="chat-time">${timeStr}</span>
      </div>
      <div class="chat-bubble bubble-incoming">
        ${chat.incomingMessage}
      </div>
      <div class="chat-bubble bubble-outgoing">
        <span class="disclosure-tag"><i class="fa-solid fa-robot"></i> ${disclosure}</span>
        ${plainReply}
      </div>
    `;
    
    if (appendAtEnd) {
      container.appendChild(sessionDiv);
    } else {
      container.insertBefore(sessionDiv, container.firstChild);
    }
  };

  // Recent Conversation Logs
  const updateChats = async () => {
    const data = await apiRequest('/api/chats');
    if (!data || !data.chats) return;

    chatsFeedContainer.innerHTML = '';

    if (data.chats.length === 0) {
      chatsFeedContainer.innerHTML = `
        <div class="empty-list text-center py-40">
          <i class="fa-regular fa-comments text-muted font-32"></i>
          <p class="mt-10">No recent auto-replies logged yet</p>
        </div>
      `;
      return;
    }

    data.chats.forEach(chat => {
      renderChatLog(chat, chatsFeedContainer, true);
    });
  };

  // Dynamically append new incoming chat pushes via SSE
  const appendChatToFeed = (chat) => {
    // Remove empty list message if it's there
    const emptyMsg = chatsFeedContainer.querySelector('.empty-list');
    if (emptyMsg) {
      chatsFeedContainer.innerHTML = '';
    }

    // Prepend new chat item to the top
    renderChatLog(chat, chatsFeedContainer, false);

    // Limit feed to top 50 items
    while (chatsFeedContainer.children.length > 50) {
      chatsFeedContainer.removeChild(chatsFeedContainer.lastChild);
    }
  };

  btnRefreshChats.addEventListener('click', () => {
    updateChats();
    updateStats();
  });

  btnDisconnectWa.addEventListener('click', async () => {
    if (confirm('Are you sure you want to disconnect/logout the WhatsApp bot? This will clear the session and generate a new QR code.')) {
      const origText = btnDisconnectWa.innerHTML;
      btnDisconnectWa.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Disconnecting...';
      btnDisconnectWa.disabled = true;

      try {
        const res = await apiRequest('/api/disconnect', { method: 'POST' });
        if (res) {
          updateStatus();
        }
      } finally {
        btnDisconnectWa.innerHTML = origText;
        btnDisconnectWa.disabled = false;
      }
    }
  });

  // Setup Server-Sent Events (SSE) for real-time updates
  const connectSSE = () => {
    console.log('Connecting to Server-Sent Events stream...');
    const eventSource = new EventSource('/api/updates');

    eventSource.addEventListener('status', (e) => {
      try {
        const data = JSON.parse(e.data);
        handleStatusUpdate(data);
      } catch (err) {
        console.error('Error parsing SSE status event:', err);
      }
    });

    eventSource.addEventListener('chat', (e) => {
      try {
        const data = JSON.parse(e.data);
        appendChatToFeed(data);
      } catch (err) {
        console.error('Error parsing SSE chat event:', err);
      }
    });

    eventSource.addEventListener('stats', (e) => {
      try {
        const data = JSON.parse(e.data);
        handleStatsUpdate(data);
      } catch (err) {
        console.error('Error parsing SSE stats event:', err);
      }
    });

    eventSource.onerror = (err) => {
      console.warn('SSE connection interrupted. Reconnecting in 5 seconds...');
      eventSource.close();
      setTimeout(connectSSE, 5000);
    };
  };

  // Initial Data Load & SSE initialization
  updateStatus();
  updateStats();
  updateBlacklist();
  updateStyles();
  updateKnowledge();
  updateChats();
  connectSSE();
});

