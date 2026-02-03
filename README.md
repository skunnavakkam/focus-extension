# Focus Extension

A smart website blocker that helps you stay focused by blocking distracting websites. Available for **Firefox** (with AI-powered reason validation) and **iPhone** (with uninstall protection).

---

## 📱 iPhone Version

Looking for the iPhone app? See the **[iOS folder](./ios/)** for:
- Native Safari Content Blocker
- Beautiful SwiftUI app
- **Uninstall protection** via Screen Time
- Configuration profile for system-level blocking

👉 **[iOS Setup Instructions](./ios/README.md)**

---

## 🦊 Firefox Extension

## Features

- 🚫 **Website Blacklist**: Block distracting websites
- 🤖 **AI Bouncer**: Uses GPT-4o-mini to evaluate your reasons for accessing blocked sites
- ⏱️ **Temporary Access**: Set time-limited access when you have legitimate reasons
- 📊 **Access History**: Track your access patterns over the last 24 hours
- ⚙️ **Customizable System Prompt**: Configure the AI bouncer's behavior to match your goals

## How It Works

1. **Add websites to your blacklist** (e.g., youtube.com, reddit.com, twitter.com)
2. **Try to visit a blocked site** - you'll be redirected to a blocking page
3. **Provide a reason** and specify how long you need access
4. **AI evaluates your reason** based on:
   - The legitimacy of your stated purpose
   - Your recent access history
   - Your configured goals (via system prompt)
5. **Get approved or denied** - if approved, you get temporary access for the specified time

## Installation

### Prerequisites

- Firefox browser
- OpenAI API key (get one from [platform.openai.com](https://platform.openai.com))

### Steps

1. **Clone or download this repository**

2. **Open Firefox and navigate to** `about:debugging#/runtime/this-firefox`

3. **Click "Load Temporary Add-on"**

4. **Navigate to the extension folder and select** `manifest.json`

5. **Configure the extension:**
   - Click the extension icon in your toolbar
   - Go to the "Settings" tab
   - Add your OpenAI API key
   - Customize the system prompt (optional)

6. **Add websites to your blacklist:**
   - Click the extension icon
   - Go to the "Blacklist" tab
   - Add domains you want to block (e.g., `youtube.com`)

## Usage

### Adding Websites to Blacklist

1. Click the extension icon
2. In the "Blacklist" tab, enter the domain name (e.g., `reddit.com`)
3. Click "Add"

### Configuring the AI Bouncer

1. Click the extension icon
2. Go to the "Settings" tab
3. Enter your OpenAI API key
4. Customize the system prompt to define your goals. For example:

```
You are helping me stay focused on my work as a software developer. 
I'm trying to avoid YouTube unless it's for technical tutorials.
I want to limit Reddit to 15 minutes per day maximum.
Be strict about entertainment sites but lenient for work-related research.
```

### Requesting Access to Blocked Sites

When you try to visit a blocked site:

1. You'll see a blocking page
2. Enter a specific, honest reason (e.g., "I need to watch a React tutorial for my work project")
3. Set how long you need access (be realistic)
4. Click "Submit Request"
5. The AI will evaluate your reason and either approve or deny access

### Viewing History

1. Click the extension icon
2. Go to the "History" tab
3. See all your access requests from the last 24 hours
4. Review which were approved and denied

## Configuration

### System Prompt

The system prompt defines how the AI bouncer evaluates your reasons. The default prompt is lenient but fair. You can customize it to:

- Be stricter or more lenient
- Focus on specific goals (e.g., "studying for exams", "avoiding social media")
- Set specific rules for different types of sites
- Define your productivity priorities

### Example System Prompts

**For Students:**
```
I'm a student preparing for finals. Help me stay focused on studying.
Block social media and entertainment strictly.
Allow educational YouTube only.
Be skeptical of any reason that sounds like procrastination.
```

**For Remote Workers:**
```
I work from home and need help avoiding distractions.
Allow work-related research and quick news checks.
Be strict about social media during work hours (9am-5pm).
Allow longer access on weekends.
```

## How the AI Makes Decisions

The AI considers:

1. **Specificity**: Vague reasons like "just checking" are usually denied
2. **Legitimacy**: Work, research, and educational purposes are favored
3. **Time appropriateness**: Requesting 60 minutes for a "quick check" is suspicious
4. **Pattern analysis**: Repeated similar requests may be denied
5. **Your goals**: As defined in your system prompt

## Technical Details

- **Model**: GPT-4o-mini (via Responses API)
- **Storage**: Local browser storage (data never leaves your device except API calls)
- **History**: Last 24 hours retained
- **Sessions**: Temporary access is tab-specific and time-limited

## Privacy

- Your blacklist, history, and settings are stored locally in your browser
- The only external API call is to OpenAI for reason validation
- Data sent to OpenAI includes: your reason, the URL, and your recent access history
- No data is sent anywhere else

## Development

### Project Structure

```
focus-extension/
├── manifest.json          # Extension manifest
├── background.js          # Background script (navigation interception)
├── block.html            # Blocking page UI
├── block.js              # Blocking page logic
├── popup.html            # Extension popup UI
├── popup.js              # Popup logic
├── icons/                # Extension icons
│   ├── icon-48.svg
│   └── icon-96.svg
└── README.md             # This file
```

### Making It Permanent

To install the extension permanently (for personal use):

1. Package the extension: `web-ext build`
2. Sign it on [addons.mozilla.org](https://addons.mozilla.org/developers/)
3. Install the signed .xpi file

Or use Firefox Developer Edition for permanent unsigned extensions.

## Troubleshooting

### "API key not configured" error
- Make sure you've added your OpenAI API key in the Settings tab
- Verify the key starts with `sk-`

### Sites not being blocked
- Check that the domain is added to your blacklist correctly (no https:// or www)
- Try refreshing the page after adding to blacklist

### AI always denies/approves
- Review your system prompt - it might be too strict or too lenient
- Check your recent history - the AI considers patterns

### Extension not working after browser restart
- Temporary extensions need to be reloaded after browser restart
- Consider signing the extension for permanent installation

## API Costs

GPT-4o-mini is very affordable:
- Costs a fraction of a cent per request
- Even with heavy use, costs are minimal

## License

MIT License - feel free to modify and use as you wish!

## Contributing

This is a personal productivity tool, but suggestions and improvements are welcome!

## Acknowledgments

Built with:
- Firefox WebExtensions API
- OpenAI GPT-4o-mini (Responses API)
- Pure vanilla JavaScript (no frameworks!)

