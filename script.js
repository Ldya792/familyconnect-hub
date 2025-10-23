# Create the JavaScript file
@"
let selectedContainer = '';
let selectedFiles = [];
let currentGalleryContainer = 'graduation';

// For tracking uploads and notifications
let fileCountCache = {};
let notificationCheckInterval;
let lastNotificationTime = Date.now();
let notificationHistory = [];
let unreadCount = 0;

// Your SAS Token
const SAS_TOKEN = 'sv=2024-11-04&ss=b&srt=sco&sp=rwdlaciytfx&se=2026-01-01T00:22:26Z&st=2025-10-13T15:07:26Z&spr=https&sig=cZUdzrV1KnGkusqtu4svu1esWdREZdMsh0UBWtPPP5A%3D';
const STORAGE_ACCOUNT = 'familyconnectstorage1';
const CONTAINERS = ['graduation', 'wedding', 'birthday', 'other'];

// Initialize
document.addEventListener('DOMContentLoaded', function() {
    setupEventListeners();
    loadGallery();
    initializeFileCountCache();
    startNotificationPolling();
    loadNotificationHistory();
});

// Close notification panel when clicking outside
document.addEventListener('click', function(e) {
    const panel = document.getElementById('notificationPanel');
    const bell = document.querySelector('.notification-bell');
    
    if (!panel.contains(e.target) && !bell.contains(e.target)) {
        panel.classList.remove('show');
    }
});

// Notification Panel Functions
function toggleNotificationPanel() {
    const panel = document.getElementById('notificationPanel');
    panel.classList.toggle('show');
    
    if (panel.classList.contains('show')) {
        markAllAsRead();
    }
}

function addNotificationToHistory(message, container, count) {
    const notification = {
        id: Date.now(),
        message: message,
        container: container,
        count: count,
        timestamp: new Date(),
        read: false
    };
    
    notificationHistory.unshift(notification);
    unreadCount++;
    
    saveNotificationHistory();
    updateNotificationPanel();
    updateBadge();
}

function updateNotificationPanel() {
    const listEl = document.getElementById('notificationList');
    
    if (notificationHistory.length === 0) {
        listEl.innerHTML = `
            <div class="notification-empty">
                <div class="notification-empty-icon"><i class="fas fa-bell-slash"></i></div>
                <div>No notifications yet</div>
            </div>
        `;
        return;
    }
    
    listEl.innerHTML = '';
    
    notificationHistory.forEach(notif => {
        const item = document.createElement('div');
        item.className = 'notification-item' + (notif.read ? '' : ' unread');
        item.onclick = () => markAsRead(notif.id);
        
        const icon = getContainerIcon(notif.container);
        const timeAgo = getTimeAgo(notif.timestamp);
        
        item.innerHTML = `
            <div class="notification-icon-wrapper">${icon}</div>
            <div class="notification-content">
                <div class="notification-message">${notif.message}</div>
                <div class="notification-time">${timeAgo}</div>
            </div>
        `;
        
        listEl.appendChild(item);
    });
}

function markAsRead(notifId) {
    const notif = notificationHistory.find(n => n.id === notifId);
    if (notif && !notif.read) {
        notif.read = true;
        unreadCount = Math.max(0, unreadCount - 1);
        saveNotificationHistory();
        updateNotificationPanel();
        updateBadge();
    }
}

function markAllAsRead() {
    notificationHistory.forEach(notif => notif.read = true);
    unreadCount = 0;
    saveNotificationHistory();
    updateNotificationPanel();
    updateBadge();
}

function clearAllNotifications() {
    if (confirm('Clear all notifications?')) {
        notificationHistory = [];
        unreadCount = 0;
        saveNotificationHistory();
        updateNotificationPanel();
        updateBadge();
    }
}

function updateBadge() {
    const badge = document.getElementById('notificationBadge');
    if (unreadCount > 0) {
        badge.textContent = unreadCount > 99 ? '99+' : unreadCount;
        badge.classList.remove('hidden');
    } else {
        badge.classList.add('hidden');
    }
}

function saveNotificationHistory() {
    localStorage.setItem('familyConnectNotifications', JSON.stringify(notificationHistory));
    localStorage.setItem('familyConnectUnreadCount', unreadCount);
}

function loadNotificationHistory() {
    const saved = localStorage.getItem('familyConnectNotifications');
    if (saved) {
        notificationHistory = JSON.parse(saved);
        // Convert timestamp strings back to Date objects
        notificationHistory.forEach(n => n.timestamp = new Date(n.timestamp));
    }
    
    const savedUnread = localStorage.getItem('familyConnectUnreadCount');
    if (savedUnread) {
        unreadCount = parseInt(savedUnread);
    }
    
    updateNotificationPanel();
    updateBadge();
}

function getContainerIcon(container) {
    const icons = {
        'graduation': '<i class="fas fa-graduation-cap"></i>',
        'wedding': '<i class="fas fa-heart"></i>',
        'birthday': '<i class="fas fa-birthday-cake"></i>',
        'other': '<i class="fas fa-images"></i>'
    };
    return icons[container] || '<i class="fas fa-images"></i>';
}

function getTimeAgo(timestamp) {
    const now = new Date();
    const diff = Math.floor((now - timestamp) / 1000); // seconds
    
    if (diff < 60) return 'Just now';
    if (diff < 3600) return Math.floor(diff / 60) + ' minutes ago';
    if (diff < 86400) return Math.floor(diff / 3600) + ' hours ago';
    if (diff < 604800) return Math.floor(diff / 86400) + ' days ago';
    return timestamp.toLocaleDateString();
}

function setupEventListeners() {
    // Folder selection
    document.querySelectorAll('.folder').forEach(folder => {
        folder.addEventListener('click', function() {
            document.querySelectorAll('.folder').forEach(f => f.classList.remove('selected'));
            this.classList.add('selected');
            selectedContainer = this.dataset.container;
            showNotification(`📁 Selected folder: ${this.querySelector('.folder-name').textContent}`, 'info');
        });
    });
    
    // File input
    document.getElementById('fileInput').addEventListener('change', handleFileSelect);
    
    // Drag and drop
    const uploadArea = document.getElementById('uploadArea');
    uploadArea.addEventListener('dragover', handleDragOver);
    uploadArea.addEventListener('dragleave', handleDragLeave);
    uploadArea.addEventListener('drop', handleDrop);
}

function handleDragOver(e) {
    e.preventDefault();
    e.currentTarget.classList.add('dragover');
}

function handleDragLeave(e) {
    e.preventDefault();
    e.currentTarget.classList.remove('dragover');
}

function handleDrop(e) {
    e.preventDefault();
    e.currentTarget.classList.remove('dragover');
    const files = Array.from(e.dataTransfer.files);
    addFiles(files);
}

function handleFileSelect(e) {
    if (!selectedContainer) {
        showNotification('⚠️ Please select a folder first!', 'error');
        return;
    }
    
    const files = Array.from(e.target.files);
    addFiles(files);
}

function addFiles(files) {
    selectedFiles = [...selectedFiles, ...files];
    displayFilePreviews();
    document.getElementById('uploadBtn').disabled = selectedFiles.length === 0;
}

function displayFilePreviews() {
    const filePreviewSection = document.getElementById('filePreviewSection');
    const fileGrid = document.getElementById('fileGrid');
    
    fileGrid.innerHTML = '';
    
    selectedFiles.forEach((file, index) => {
        const filePreview = document.createElement('div');
        filePreview.className = 'file-preview';
        
        const isImage = file.type.startsWith('image/');
        const isVideo = file.type.startsWith('video/');
        
        let previewContent = '';
        if (isImage) {
            const imageUrl = URL.createObjectURL(file);
            previewContent = `<img src="${imageUrl}" class="file-preview-image" alt="${file.name}">`;
        } else if (isVideo) {
            previewContent = `<div class="file-preview-icon"><i class="fas fa-video"></i></div>`;
        } else {
            previewContent = `<div class="file-preview-icon"><i class="fas fa-file"></i></div>`;
        }
        
        filePreview.innerHTML = `
            ${previewContent}
            <div class="file-preview-info">
                <div class="file-preview-name">${file.name}</div>
                <div class="file-preview-size">${formatFileSize(file.size)}</div>
                <div class="file-preview-status ready">Ready</div>
            </div>
            <button class="remove-file-btn" onclick="removeFile(${index})"><i class="fas fa-times"></i></button>
        `;
        
        fileGrid.appendChild(filePreview);
    });
    
    filePreviewSection.style.display = selectedFiles.length > 0 ? 'block' : 'none';
}

function removeFile(index) {
    selectedFiles.splice(index, 1);
    displayFilePreviews();
    document.getElementById('uploadBtn').disabled = selectedFiles.length === 0;
}

function formatFileSize(bytes) {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

async function uploadFiles() {
    if (selectedFiles.length === 0 || !selectedContainer) return;
    
    const uploadBtn = document.getElementById('uploadBtn');
    const progressSection = document.getElementById('progressSection');
    const progressFill = document.getElementById('progressFill');
    const progressText = document.getElementById('progressText');
    
    uploadBtn.disabled = true;
    uploadBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Uploading...';
    progressSection.style.display = 'block';
    
    let uploadedCount = 0;
    const totalFiles = selectedFiles.length;
    
    showNotification(`🚀 Starting upload of ${totalFiles} files to ${selectedContainer} container...`, 'info');
    
    for (let i = 0; i < selectedFiles.length; i++) {
        const file = selectedFiles[i];
        const filePreviews = document.querySelectorAll('.file-preview');
        const statusElement = filePreviews[i].querySelector('.file-preview-status');
        
        try {
            statusElement.textContent = 'Uploading...';
            statusElement.className = 'file-preview-status uploading';
            progressText.textContent = `Uploading ${file.name}... (${i + 1}/${totalFiles})`;
            
            // Upload to Azure Blob Storage
            await uploadToAzureBlob(file, selectedContainer);
            
            statusElement.textContent = 'Success!';
            statusElement.className = 'file-preview-status success';
            uploadedCount++;
            
            showNotification(`✅ ${file.name} uploaded successfully to ${selectedContainer} container!`, 'success');
            
        } catch (error) {
            console.error('Upload error:', error);
            statusElement.textContent = 'Error';
            statusElement.className = 'file-preview-status error';
            showNotification(`❌ Failed to upload ${file.name}: ${error.message}`, 'error');
        }
        
        // Update progress
        const progress = ((i + 1) / totalFiles) * 100;
        progressFill.style.width = progress + '%';
    }
    
    uploadBtn.disabled = false;
    uploadBtn.innerHTML = '<i class="fas fa-cloud-upload-alt"></i> Upload to Family Cloud';
    
    if (uploadedCount === totalFiles) {
        progressText.textContent = `🎉 All ${totalFiles} files uploaded successfully!`;
        showNotification(`🎉 All ${totalFiles} files uploaded successfully to ${selectedContainer} container!`, 'success');
        
        // Update cache immediately after upload
        await updateFileCountForContainer(selectedContainer);
        
        // Auto-refresh gallery after successful upload
        setTimeout(() => {
            currentGalleryContainer = selectedContainer;
            switchGalleryContainer(selectedContainer);
            loadGallery();
        }, 1000);
        
        // Clear the file selection
        selectedFiles = [];
        displayFilePreviews();
        document.getElementById('fileInput').value = '';
    } else {
        progressText.textContent = `⚠️ ${uploadedCount}/${totalFiles} files uploaded successfully`;
        showNotification(`⚠️ ${uploadedCount}/${totalFiles} files uploaded successfully`, 'error');
    }
}

async function uploadToAzureBlob(file, container) {
    // Create the blob URL with your SAS token
    const blobUrl = `https://${STORAGE_ACCOUNT}.blob.core.windows.net/${container}/${encodeURIComponent(file.name)}?${SAS_TOKEN}`;
    
    // Upload file to Azure Blob Storage
    const response = await fetch(blobUrl, {
        method: 'PUT',
        body: file,
        headers: {
            'x-ms-blob-type': 'BlockBlob',
            'Content-Type': file.type || 'application/octet-stream'
        }
    });
    
    if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`Upload failed: ${response.status} ${response.statusText} - ${errorText}`);
    }
    
    return response;
}

// Gallery Functions
async function listBlobsInContainer(containerName) {
    const listUrl = `https://${STORAGE_ACCOUNT}.blob.core.windows.net/${containerName}?restype=container&comp=list&${SAS_TOKEN}`;
    
    try {
        const response = await fetch(listUrl);
        
        if (!response.ok) {
            throw new Error(`Failed to list blobs: ${response.status} ${response.statusText}`);
        }
        
        const xmlText = await response.text();
        const parser = new DOMParser();
        const xmlDoc = parser.parseFromString(xmlText, 'text/xml');
        
        const blobs = [];
        const blobElements = xmlDoc.getElementsByTagName('Blob');
        
        for (let i = 0; i < blobElements.length; i++) {
            const nameElement = blobElements[i].getElementsByTagName('Name')[0];
            const propertiesElement = blobElements[i].getElementsByTagName('Properties')[0];
            const contentTypeElement = propertiesElement.getElementsByTagName('Content-Type')[0];
            
            const blobName = nameElement.textContent;
            const contentType = contentTypeElement ? contentTypeElement.textContent : '';
            
            // Only include images and videos
            if (contentType.startsWith('image/') || contentType.startsWith('video/')) {
                blobs.push({
                    name: blobName,
                    url: `https://${STORAGE_ACCOUNT}.blob.core.windows.net/${containerName}/${encodeURIComponent(blobName)}?${SAS_TOKEN}`,
                    contentType: contentType
                });
            }
        }
        
        return blobs;
        
    } catch (error) {
        console.error('Error listing blobs:', error);
        throw error;
    }
}

function displayUploadedImages(blobs) {
    const galleryContainer = document.getElementById('galleryContainer');
    
    if (blobs.length === 0) {
        galleryContainer.innerHTML = `
            <div class="gallery-empty">
                <div class="gallery-empty-icon"><i class="fas fa-images"></i></div>
                <div class="gallery-empty-text">No family photos uploaded yet</div>
                <div class="gallery-empty-subtext">Upload some precious memories to see them here!</div>
            </div>
        `;
        return;
    }
    
    const galleryGrid = document.createElement('div');
    galleryGrid.className = 'gallery-grid';
    
    blobs.forEach(blob => {
        const isImage = blob.contentType.startsWith('image/');
        
        const galleryItem = document.createElement('div');
        galleryItem.className = 'gallery-item';
        galleryItem.onclick = () => viewFullImage(blob.url, blob.name);
        
        if (isImage) {
            galleryItem.innerHTML = `
                <img src="${blob.url}" class="gallery-item-image" alt="${blob.name}">
                <div class="gallery-item-name">${blob.name}</div>
            `;
        } else {
            galleryItem.innerHTML = `
                <div class="file-preview-icon"><i class="fas fa-video"></i></div>
                <div class="gallery-item-name">${blob.name}</div>
            `;
        }
        
        galleryGrid.appendChild(galleryItem);
    });
    
    galleryContainer.innerHTML = '';
    galleryContainer.appendChild(galleryGrid);
}

async function loadGallery() {
    const galleryContainer = document.getElementById('galleryContainer');
    
    galleryContainer.innerHTML = `
        <div class="gallery-loading">
            <div><i class="fas fa-spinner fa-spin"></i> Loading family memories from ${currentGalleryContainer}...</div>
        </div>
    `;
    
    try {
        const blobs = await listBlobsInContainer(currentGalleryContainer);
        displayUploadedImages(blobs);
    } catch (error) {
        console.error('Error loading gallery:', error);
        galleryContainer.innerHTML = `
            <div class="gallery-empty">
                <div class="gallery-empty-icon"><i class="fas fa-exclamation-triangle"></i></div>
                <div class="gallery-empty-text">Error loading family photos</div>
                <div class="gallery-empty-subtext">${error.message}</div>
            </div>
        `;
        showNotification(`❌ Error loading gallery: ${error.message}`, 'error');
    }
}

function switchGalleryContainer(containerName) {
    currentGalleryContainer = containerName;
    
    // Update active tab
    document.querySelectorAll('.gallery-tab').forEach(tab => {
        tab.classList.remove('active');
        if (tab.dataset.container === containerName) {
            tab.classList.add('active');
        }
    });
    
    loadGallery();
}

function viewFullImage(imageUrl, imageName) {
    const modal = document.getElementById('imageModal');
    const modalImage = document.getElementById('modalImage');
    const modalFilename = document.getElementById('modalFilename');
    
    modalImage.src = imageUrl;
    modalFilename.textContent = imageName;
    modal.classList.add('show');
}

function closeModal() {
    const modal = document.getElementById('imageModal');
    modal.classList.remove('show');
}

// NOTIFICATION SYSTEM FOR NEW UPLOADS

async function initializeFileCountCache() {
    console.log('Initializing file count cache...');
    for (const container of CONTAINERS) {
        try {
            const blobs = await listBlobsInContainer(container);
            fileCountCache[container] = blobs.length;
            console.log(`${container}: ${blobs.length} files`);
        } catch (error) {
            console.error(`Error initializing cache for ${container}:`, error);
            fileCountCache[container] = 0;
        }
    }
    console.log('File count cache initialized:', fileCountCache);
}

async function updateFileCountForContainer(containerName) {
    try {
        const blobs = await listBlobsInContainer(containerName);
        fileCountCache[containerName] = blobs.length;
    } catch (error) {
        console.error(`Error updating cache for ${containerName}:`, error);
    }
}

function startNotificationPolling() {
    // Check for new uploads every 10 seconds
    notificationCheckInterval = setInterval(checkForNewUploads, 10000);
    console.log('Upload notification polling started (checking every 10 seconds)');
}

async function checkForNewUploads() {
    console.log('Checking for new uploads...');
    
    let newUploadsDetected = [];
    
    for (const container of CONTAINERS) {
        try {
            const blobs = await listBlobsInContainer(container);
            const currentCount = blobs.length;
            const cachedCount = fileCountCache[container] || 0;
            
            if (currentCount > cachedCount) {
                const newFilesCount = currentCount - cachedCount;
                newUploadsDetected.push({
                    container: container,
                    count: newFilesCount
                });
                fileCountCache[container] = currentCount;
                console.log(`New uploads detected in ${container}: ${newFilesCount} file(s)`);
            }
        } catch (error) {
            console.error(`Error checking ${container}:`, error);
        }
    }
    
    if (newUploadsDetected.length > 0) {
        showUploadNotificationBanner(newUploadsDetected);
    }
}

function showUploadNotificationBanner(uploads) {
    const banner = document.getElementById('uploadNotificationBanner');
    const text = document.getElementById('uploadNotificationText');
    
    // Don't show notification if it was shown less than 5 seconds ago
    if (Date.now() - lastNotificationTime < 5000) {
        return;
    }
    
    let message = '';
    const totalFiles = uploads.reduce((sum, u) => sum + u.count, 0);
    
    if (uploads.length === 1) {
        const upload = uploads[0];
        const containerName = getContainerDisplayName(upload.container);
        message = `${totalFiles} new family photo(s) uploaded to ${containerName}!`;
        
        // Add to notification history
        addNotificationToHistory(message, upload.container, totalFiles);
    } else {
        message = `${totalFiles} new family photo(s) uploaded to ${uploads.length} categories!`;
        
        // Add to notification history
        uploads.forEach(upload => {
            const containerName = getContainerDisplayName(upload.container);
            addNotificationToHistory(
                `${upload.count} family photo(s) uploaded to ${containerName}`,
                upload.container,
                upload.count
            );
        });
    }
    
    text.textContent = message;
    banner.classList.add('show');
    
    lastNotificationTime = Date.now();
    
    // Auto-hide after 10 seconds
    setTimeout(() => {
        banner.classList.remove('show');
    }, 10000);
    
    // Also show a regular notification
    showNotification(`🔔 ${message} Click the banner to refresh!`, 'warning');
}

function getContainerDisplayName(container) {
    const names = {
        'graduation': 'Graduation',
        'wedding': 'Wedding',
        'birthday': 'Birthday',
        'other': 'Other Memories'
    };
    return names[container] || container;
}

function handleNewUploadNotification() {
    const banner = document.getElementById('uploadNotificationBanner');
    banner.classList.remove('show');
    
    // Refresh the current gallery
    loadGallery();
    showNotification('🔄 Family gallery refreshed!', 'success');
}

function showNotification(message, type) {
    const notification = document.getElementById('notification');
    const icon = type === 'success' ? '✅' : type === 'error' ? '❌' : type === 'warning' ? '⚠️' : 'ℹ️';
    
    notification.innerHTML = `<span class="notification-icon">${icon}</span>${message}`;
    notification.className = `notification ${type}`;
    notification.classList.add('show');
    
    setTimeout(() => {
        notification.classList.remove('show');
    }, 5000);
}
"@ | Out-File -FilePath "script.js" -Encoding UTF8