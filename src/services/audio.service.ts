
import { Injectable, signal, NgZone } from '@angular/core';

@Injectable({
  providedIn: 'root'
})
export class AudioService {
  isListening = signal(false);
  finalTranscript = signal('');
  interimTranscript = signal('');
  error = signal<string | null>(null);

  private recognition: any | null = null;
  private voices: SpeechSynthesisVoice[] = [];
  
  constructor(private ngZone: NgZone) {
    this.initializeSpeechRecognition();
    this.initializeVoices();
  }

  private initializeSpeechRecognition(): void {
    try {
        const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
        if (SpeechRecognition) {
            this.recognition = new SpeechRecognition();
            this.recognition.continuous = false;
            this.recognition.interimResults = true;
            this.recognition.lang = 'en-US';

            this.recognition.onstart = () => {
              this.ngZone.run(() => {
                this.isListening.set(true);
                this.finalTranscript.set('');
                this.interimTranscript.set('');
              });
            };

            this.recognition.onresult = (event: any) => {
              this.ngZone.run(() => {
                let interim = '';
                let final = '';
                for (let i = event.resultIndex; i < event.results.length; ++i) {
                  if (event.results[i].isFinal) {
                    final += event.results[i][0].transcript;
                  } else {
                    interim += event.results[i][0].transcript;
                  }
                }
                this.interimTranscript.set(interim);
                if(final) {
                    this.finalTranscript.set(final.trim());
                }
              });
            };

            this.recognition.onend = () => {
              this.ngZone.run(() => {
                this.isListening.set(false);
              });
            };

            this.recognition.onerror = (event: any) => {
              this.ngZone.run(() => {
                this.error.set(`Speech recognition error: ${event.error}`);
                console.error('Speech recognition error', event);
                this.isListening.set(false);
              });
            };
        } else {
            this.error.set('Speech recognition is not supported in this browser.');
        }
    } catch (e) {
        this.error.set('Could not initialize speech recognition. Your browser may not support it.');
        console.error(e);
    }
  }

  private initializeVoices(): void {
    if ('speechSynthesis' in window) {
      // The voices array is often populated asynchronously.
      window.speechSynthesis.onvoiceschanged = () => {
        this.voices = window.speechSynthesis.getVoices();
      };
      // For browsers that load them immediately.
      this.voices = window.speechSynthesis.getVoices();
    }
  }

  async requestPermission(): Promise<boolean> {
      try {
          const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
          // We don't need to use the stream, just getting it confirms permission.
          // Stop tracks to release microphone.
          stream.getTracks().forEach(track => track.stop());
          return true;
      } catch (err) {
          console.error('Microphone permission denied.', err);
          return false;
      }
  }

  toggleListening(): void {
    if (this.isListening()) {
      this.recognition?.stop();
    } else {
      this.recognition?.start();
    }
  }

  speak(text: string): void {
    if (!('speechSynthesis' in window)) {
      this.error.set('Text-to-speech is not supported in this browser.');
      return;
    }
    
    // Cancel any ongoing speech
    if (window.speechSynthesis.speaking) {
        window.speechSynthesis.cancel();
    }

    const utterance = new SpeechSynthesisUtterance(text);
    
    // Find a more natural, high-quality voice
    const ukFemaleVoice = this.voices.find(voice => 
        voice.lang === 'en-GB' && voice.name.includes('Google')
    ) || this.voices.find(voice => 
        voice.lang === 'en-GB' && voice.name.includes('Female')
    ) || this.voices.find(voice => voice.lang === 'en-GB');

    if (ukFemaleVoice) {
      utterance.voice = ukFemaleVoice;
    }

    utterance.lang = 'en-GB';
    utterance.rate = 1.0;
    utterance.pitch = 1.0;
    
    utterance.onerror = (event) => {
      this.ngZone.run(() => {
        this.error.set(`Text-to-speech error: ${event.error}`);
        console.error('Speech synthesis error', event);
      });
    };
    
    window.speechSynthesis.speak(utterance);
  }
}
