# Spoiler Filter

Look, I'm a fashionably late guy. I didn't buy GTA 6 on release. I probably won't watch Doomsday the day it comes out. And I watch basketball on tape delay. That said, I want to browse the internet without getting spoiled on past cultural events I care about. Is that too much to ask? To some websites, seemingly yes. Enter Spoiler Filter.

Spoiler Filter is a Chrome Manifest V3 extension that hides page items that contain your keywords. It checks text and image descriptions, treats capitalization as equivalent, and matches keywords as substrings. For example, `GTA6` also matches `gta6 trailer`. Enter `GTA 6` on a separate line to catch the spaced spelling.

## Install in Chrome

1. Open `chrome://extensions`.
2. Turn on **Developer mode**.
3. Choose **Load unpacked** and select the folder containing `manifest.json`.
4. Open **Spoiler Filter** from Chrome’s Extensions menu, enter one rule per line, and select **Save keywords**. Use `+` between terms to require all of them in the same item. For example, `GTA + ending` and `GTA+ending` both require the two terms. An item is hidden if it matches any line.
5. Reload tabs that were open before you installed the extension.

With keywords configured, the extension covers a newly opened page while it scans the initial DOM. It hides matching cards or list items, including their thumbnails, and replaces each with a notice listing the rules that matched that item. Select **Show anyway** to reveal an individual item. The extension also scans content added as you scroll or navigate within a site. Clearing and saving the keyword list restores filtered content that's still in the page.

Keywords are stored locally in Chrome. Filtering works on web pages where Chrome allows content scripts. It relies on DOM text and metadata, so spoilers that appear only inside image pixels, video, or audio are outside its coverage.
