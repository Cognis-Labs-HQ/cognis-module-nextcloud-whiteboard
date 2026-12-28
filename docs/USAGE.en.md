# Usage

Create and share collaborative drawing canvases in Cognis.

## Prerequisites

An administrator must configure the Whiteboard server and its API key. Both Cognis and the browser must reach that server. Editing requires write access to the selected board.

## Examples

**Configure the service**

1. Open Nextcloud Whiteboard Settings in Administration. Enter the Whiteboard Server URL and the matching server API key, at least 16 characters long.
2. Set the image upload limit in bytes. The default is 1,048,576 bytes; `0` disables pasted-image uploads. Save and run the enablement check before enabling the module. Both Cognis and each browser need access to the server; a reverse proxy must pass websocket upgrades.

**Create, edit and share**

1. Open `/whiteboards` and choose New Board, or select a saved board. Wait until the canvas is connected before editing. With multiple saved boards, type part of a title to filter the list. Clear the field to see all boards again. Owners can rename a board by double-clicking its title and pressing Enter.
2. Choose drawing, shape, text or selection tools. Use undo/redo to revise a change. Middle-button dragging pans your own view without changing the shared drawing. In a text box, press Enter for a new line and Ctrl+Enter to save. The text box grows and shrinks as you add or remove lines. Drag a side handle to wrap text and grow the box vertically. Formatting applies to the whole box unless you select some text. Click outside to save. Editing preserves the text colour. The picker shows the selected object’s colour. Switch objects freely, then clear the selection to restore your drawing colour. Use the Eyedropper to copy a colour onto the selected object or, with nothing selected, to set the drawing colour. Press Escape to discard it. Changing the font size while editing resizes the draft immediately. Ctrl+Enter keeps the selected size. Drag a corner to resize text proportionally. The opposite corner stays fixed and the text stays upright. Long words fill the space left on a line before wrapping. Right-to-left text keeps its reading order when saved or resized. Text can wrap after a hyphen. Underline and strikethrough appear from the first character typed in a new box.
3. As the owner, open Share and grant read or write access. A read-only recipient can pan and zoom but cannot edit. Open link shares through their provided link so Cognis can check access.
4. To inspect saved boards and readiness as an administrator:

```sh
cognisctl modules:nextcloud-whiteboard:ping
cognisctl modules:nextcloud-whiteboard:whiteboards
```

Administration → Whiteboards provides All, Active and Troubled canvas filters and confirmed deletion. Deletion removes the board's stored content and revokes its shares; a later replacement is a blank board, not restoration of deleted drawing data.

## Expected Results

Authorized participants see the shared board. Drawing changes synchronize; panning moves only your own viewport. Saving a disposable canvas creates a retained copy.

## Troubleshooting

Check server reachability, websocket proxy support and the configured key when preparation fails. Read-only access deliberately hides editing actions; ask the owner for write access.
