// Block page script

// Chrome compatibility: use chrome when browser is unavailable.
if (typeof browser === 'undefined' && typeof chrome !== 'undefined') {
  var browser = chrome;
}

// Get URL parameters
const urlParams = new URLSearchParams(window.location.search);
const blockedUrl = urlParams.get('url');
const tabId = parseInt(urlParams.get('tabId'));
const goalSet = urlParams.get('goalSet') === 'true';
const sessionExpired = urlParams.get('expired') === 'true';

// Display blocked URL
document.getElementById('blockedUrl').textContent = blockedUrl || 'Unknown URL';

// If session expired, show a message
if (sessionExpired) {
  const heading = document.querySelector('h1');
  if (heading) {
    heading.textContent = 'Time\'s Up';
  }
  const icon = document.querySelector('.icon-container');
  if (icon) {
    icon.textContent = '⏰';
  }
  // Show a toast/notice about expiration
  showError('Your access time has expired. Request access again if needed.');
}

// Show/Hide Goal Input
const goalSection = document.getElementById('dailyGoalSection');
const goalInput = document.getElementById('dailyGoal');

if (!goalSet) {
  goalSection.classList.remove('hidden');
  // goalInput.required = false; // Optional
}

// Handle form submission
document.getElementById('reasonForm').addEventListener('submit', async (e) => {
  e.preventDefault();

  const reason = document.getElementById('reason').value.trim();
  const lockTimeMinutes = parseInt(document.getElementById('lockTime').value);
  const dailyGoal = goalInput.value.trim();

  if (!reason) {
    showError('Please provide a reason.');
    return;
  }
  
  // Goal is optional now

  if (!lockTimeMinutes || lockTimeMinutes < 1) {
    showError('Please provide a valid lock time.');
    return;
  }

  // Show loading
  document.getElementById('reasonForm').style.display = 'none';
  document.getElementById('loading').style.display = 'block';
  document.getElementById('error').style.display = 'none';

  try {
    // Send to background script
    const response = await browser.runtime.sendMessage({
      type: 'CHECK_REASON',
      reason,
      lockTimeMinutes,
      url: blockedUrl,
      tabId,
      dailyGoal: !goalSet ? dailyGoal : null
    });

    if (response.success) {
      // Show success animation briefly if you wanted, then redirect
      window.location.href = blockedUrl;
    } else {
      // Show error
      showError(response.error || 'Access denied. Closing tab...');
      document.getElementById('loading').style.display = 'none';
      
      // The background script will close the tab, but we can also try to close it here or redirect
      // after a short delay to let the user read the message
      setTimeout(() => {
        window.close(); 
        // Fallback if window.close() is blocked (scripts can only close windows they opened)
        // Redirect to a blank page or google
        if (!window.closed) {
           window.location.href = "about:blank";
        }
      }, 2000);
    }
  } catch (error) {
    console.error('Error:', error);
    showError('An error occurred: ' + error.message);
    document.getElementById('reasonForm').style.display = 'block';
    document.getElementById('loading').style.display = 'none';
  }
});

function showError(message) {
  const errorDiv = document.getElementById('error');
  const errorText = document.getElementById('errorText');
  errorText.textContent = message;
  errorDiv.style.display = 'flex';
}
