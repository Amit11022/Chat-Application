import { useEffect, useRef, useState } from 'react';
import EmojiPicker, { Theme } from 'emoji-picker-react';
import { FaRegSmile, FaImage, FaPaperPlane } from 'react-icons/fa';

/**
 * Message input bar with text input, emoji picker popover, image selector, and send button.
 */
const MessageSend = ({
  onSendMessage,
  onTyping,
  onStopTyping,
  disabled = false,
  theme = 'light',
}) => {
  const [text, setText] = useState('');
  const [showEmoji, setShowEmoji] = useState(false);
  const [imageFile, setImageFile] = useState(null);
  const [imagePreview, setImagePreview] = useState('');
  const fileInputRef = useRef(null);
  const emojiWrapperRef = useRef(null);
  const typingTimeoutRef = useRef(null);
  const isTypingRef = useRef(false);

  useEffect(() => {
    return () => {
      if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
      if (isTypingRef.current) {
        onStopTyping?.();
        isTypingRef.current = false;
      }
    };
  }, [onStopTyping]);

  const stopTypingNow = () => {
    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
      typingTimeoutRef.current = null;
    }
    if (isTypingRef.current) {
      onStopTyping?.();
      isTypingRef.current = false;
    }
  };

  const handleTextChange = (e) => {
    const value = e.target.value;
    setText(value);

    if (!value.trim()) {
      stopTypingNow();
      return;
    }

    if (!isTypingRef.current) {
      isTypingRef.current = true;
      onTyping?.();
    }

    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = setTimeout(() => {
      stopTypingNow();
    }, 1500);
  };

  useEffect(() => {
    return () => {
      if (imagePreview) URL.revokeObjectURL(imagePreview);
    };
  }, [imagePreview]);

  // Close emoji picker when clicking outside
  useEffect(() => {
    const handleOutsideClick = (e) => {
      if (
        emojiWrapperRef.current &&
        !emojiWrapperRef.current.contains(e.target)
      ) {
        setShowEmoji(false);
      }
    };
    if (showEmoji) {
      document.addEventListener('mousedown', handleOutsideClick);
    }
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [showEmoji]);

  const handleEmojiClick = (emojiData) => {
    setText((prev) => prev + emojiData.emoji);
    if (!isTypingRef.current) {
      isTypingRef.current = true;
      onTyping?.();
    }
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = setTimeout(() => {
      stopTypingNow();
    }, 1500);
  };

  const handleImagePick = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (imagePreview) URL.revokeObjectURL(imagePreview);
    setImageFile(file);
    setImagePreview(URL.createObjectURL(file));
  };

  const clearImage = () => {
    if (imagePreview) URL.revokeObjectURL(imagePreview);
    setImageFile(null);
    setImagePreview('');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed && !imageFile) return;

    stopTypingNow();

    onSendMessage?.({
      text: trimmed,
      imageFile,
      imagePreview,
    });

    setText('');
    setShowEmoji(false);
    setImageFile(null);
    setImagePreview('');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const canSend = !disabled && (text.trim().length > 0 || Boolean(imageFile));

  return (
    <div>
      {imagePreview && (
        <div className="composer-image-preview">
          <img src={imagePreview} alt="Selected upload preview" />
          <span>{imageFile?.name || 'Image selected'}</span>
          <button
            type="button"
            className="remove-preview-btn"
            onClick={clearImage}
          >
            Remove
          </button>
        </div>
      )}

      <form className="message-send-bar" onSubmit={handleSubmit}>
        <div ref={emojiWrapperRef}>
          <button
            type="button"
            className="composer-icon-btn"
            onClick={() => setShowEmoji((prev) => !prev)}
            aria-label="Open emoji picker"
            disabled={disabled}
          >
            <FaRegSmile />
          </button>
          {showEmoji && (
            <div className="emoji-popover">
              <EmojiPicker
                onEmojiClick={handleEmojiClick}
                width={300}
                height={360}
                theme={theme === 'dark' ? Theme.DARK : Theme.LIGHT}
                searchDisabled
                skinTonesDisabled
              />
            </div>
          )}
        </div>

        <button
          type="button"
          className="composer-icon-btn"
          onClick={() => fileInputRef.current?.click()}
          aria-label="Attach image"
          disabled={disabled}
        >
          <FaImage />
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif"
          className="file-input-hidden"
          style={{ display: 'none' }}
          onChange={handleImagePick}
        />

        <input
          type="text"
          className="composer-input"
          placeholder="Type a message..."
          value={text}
          onChange={handleTextChange}
          disabled={disabled}
        />

        <button
          type="submit"
          className="send-btn"
          disabled={!canSend}
          aria-label="Send message"
        >
          <FaPaperPlane />
        </button>
      </form>
    </div>
  );
};

export default MessageSend;
