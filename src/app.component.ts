
import { ChangeDetectionStrategy, Component, effect, inject, signal, ViewChild, ElementRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { GeminiService, ScoreReport } from './services/gemini.service';
import { AudioService } from './services/audio.service';

interface Message {
  speaker: 'user' | 'examiner';
  text: string;
}

type TestState = 'idle' | 'starting' | 'in_progress' | 'processing' | 'finished' | 'error';

@Component({
  selector: 'app-root',
  templateUrl: './app.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: true,
  imports: [CommonModule],
  providers: [GeminiService, AudioService]
})
export class AppComponent {
  @ViewChild('chatContainer') private chatContainer!: ElementRef;

  geminiService = inject(GeminiService);
  audioService = inject(AudioService);

  testState = signal<TestState>('idle');
  conversation = signal<Message[]>([]);
  scoreReport = signal<ScoreReport | null>(null);
  errorMessage = signal<string | null>(null);

  isListening = this.audioService.isListening;
  
  constructor() {
    // Effect to handle incoming transcribed text from the user
    effect(() => {
      const transcript = this.audioService.finalTranscript();
      if (transcript) {
        this.conversation.update(curr => [...curr, { speaker: 'user', text: transcript }]);
        this.sendMessageToAi(transcript);
      }
    });

    // Effect to handle incoming messages from the AI
    effect(() => {
      const aiMessage = this.geminiService.lastMessage();
      if (aiMessage) {
        if (aiMessage.includes('IELTS SPEAKING SCORE REPORT')) {
          const report = this.geminiService.parseScoreReport(aiMessage);
          this.scoreReport.set(report);
          this.testState.set('finished');
          this.audioService.speak("That is the end of the speaking test. Thank you. I will now provide your score report.");
        } else {
          this.conversation.update(curr => [...curr, { speaker: 'examiner', text: aiMessage }]);
          this.audioService.speak(aiMessage);
          this.testState.set('in_progress');
        }
      }
    });

    // Effect to handle errors
    effect(() => {
        const error = this.geminiService.error() || this.audioService.error();
        if(error) {
            this.errorMessage.set(error);
            this.testState.set('error');
        }
    });

    // Effect to auto-scroll chat
    effect(() => {
        if (this.conversation()) {
            this.scrollToBottom();
        }
    });
  }

  startTest(): void {
    this.errorMessage.set(null);
    this.scoreReport.set(null);
    this.conversation.set([]);
    this.testState.set('starting');
    this.audioService.requestPermission().then(granted => {
        if (granted) {
            this.geminiService.startConversation();
        } else {
            this.errorMessage.set('Microphone permission is required to start the test.');
            this.testState.set('error');
        }
    });
  }

  toggleRecording(): void {
    if (this.testState() !== 'in_progress' && this.testState() !== 'starting') return;
    this.audioService.toggleListening();
  }

  private sendMessageToAi(message: string): void {
    this.testState.set('processing');
    this.geminiService.sendMessage(message);
  }

  private scrollToBottom(): void {
    setTimeout(() => {
      try {
        if (this.chatContainer) {
          this.chatContainer.nativeElement.scrollTop = this.chatContainer.nativeElement.scrollHeight;
        }
      } catch (err) {
        console.error('Could not scroll to bottom:', err);
      }
    }, 100);
  }

  retry(): void {
    this.testState.set('idle');
    this.errorMessage.set(null);
  }
}
