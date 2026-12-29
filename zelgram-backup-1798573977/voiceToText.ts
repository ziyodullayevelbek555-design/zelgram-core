import { settings, toast } from './shared';

function write(editor: HTMLElement, text: string, replace: number) {
  editor.focus();
  const selection = window.getSelection()!;
  if (!editor.contains(selection.anchorNode)) {
    selection.selectAllChildren(editor);
    selection.collapseToEnd();
  }
  for (let i = 0; i < replace; i++) {
    selection.modify('extend', 'backward', 'character');
  }
  // insertText haqiqiy input hodisasini chiqaradi, Telegram uni ko‘radi
  document.execCommand('insertText', false, text);
}

export function createVoiceButton(wrapper: HTMLElement) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'zx-voice';
  button.textContent = '🎙️T';
  button.title = 'Bosib turib gapiring';
  let recognition: any;

  const stop = () => {
    recognition?.stop();
    button.classList.remove('on');
  };

  button.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    const Recognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    const editor = wrapper.querySelector<HTMLElement>('#editable-message-text');
    if (!Recognition || !editor) {
      toast('Bu brauzer ovozni matnga aylantira olmaydi. Chrome yoki Edge’da oching.');
      return;
    }
    recognition?.abort();
    let written = 0;
    recognition = new Recognition();
    recognition.lang = settings().voiceLang;
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.onresult = (event: any) => {
      const text = Array.from(event.results, (r: any) => r[0].transcript).join('');
      if (!editor.isConnected) return;
      write(editor, text, written);
      written = [...text].length;
    };
    recognition.onerror = (event: any) => {
      if (event.error !== 'aborted') toast(`Ovoz tanilmadi: ${event.error}`);
      stop();
    };
    button.classList.add('on');
    recognition.start();
  });
  ['pointerup', 'pointerleave', 'pointercancel'].forEach((type) => button.addEventListener(type, stop));
  return button;
}
