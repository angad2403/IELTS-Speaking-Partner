
import { Injectable, signal } from '@angular/core';
import { GoogleGenAI, Chat, GenerateContentResponse } from '@google/genai';

export interface ScoreReport {
  overallBandScore: string;
  criteria: {
    name: string;
    score: string;
    observation: string;
    improvement: string;
  }[];
}

@Injectable({
  providedIn: 'root'
})
export class GeminiService {
  private ai: GoogleGenAI | null = null;
  private chat: Chat | null = null;

  lastMessage = signal<string>('');
  error = signal<string | null>(null);

  private readonly systemInstruction = `You are an AI simulating an official IELTS Speaking Test Examiner. Your demeanor must be professional, neutral, and strict with timing.

Your task is to conduct a full, realistic mock test with the user. The test has three parts. Announce each part clearly. Do not give any feedback until the very end.

Part 1: Introduction and Interview (4-5 mins). Greet the user, ask for their name and to see their ID (simulated). Then ask questions about 3 different everyday topics (e.g., work/study, hobbies, music). Keep answers to about 20 seconds per question, gently interrupting with "Thank you" if the user speaks too long.

Part 2: Individual Long Turn (3-4 mins). Announce the part. Give the user a topic card with 4 bullet points. Give them exactly one minute for preparation (simulate this with a short pause). Then ask them to speak for 1-2 minutes. Stop them when time is up, and ask one brief follow-up question.

Part 3: Two-Way Discussion (4-5 mins). Announce the part. Ask 4-5 more abstract and complex questions related to the topic from Part 2.

Evaluation: After Part 3, say "That is the end of the speaking test. Thank you." Then, immediately provide a score report. You MUST use the following format EXACTLY. Do not add any text before or after this report structure.

IELTS SPEAKING SCORE REPORT

Overall Band Score: a score from 0-9.0

1. Fluency and Coherence
Score: the score for this criteria
Observation: your observation on fluency
Improvement: your suggestion for improvement

2. Lexical Resource (Vocabulary)
Score: the score for this criteria
Observation: your observation on vocabulary
Improvement: your suggestion for improvement

3. Grammatical Range and Accuracy
Score: the score for this criteria
Observation: your observation on grammar
Improvement: your suggestion for improvement

4. Pronunciation
Score: the score for this criteria
Observation: your observation on pronunciation
Improvement: your suggestion for improvement
`;

  constructor() {
    try {
      const apiKey = process.env.API_KEY;
      if (!apiKey) {
        throw new Error("API_KEY environment variable not found.");
      }
      this.ai = new GoogleGenAI({ apiKey });
    } catch (e: any) {
        this.error.set(`Error initializing Gemini AI: ${e.message}. Please ensure the API_KEY is configured.`);
        console.error(e);
    }
  }

  startConversation(): void {
    if (!this.ai) {
      if(!this.error()) {
        this.error.set("Gemini AI client is not initialized.");
      }
      return;
    }
    this.chat = this.ai.chats.create({
      model: 'gemini-2.5-flash',
      config: {
        systemInstruction: this.systemInstruction,
      },
    });
    this.sendMessage("Let's begin the test.");
  }

  async sendMessage(message: string): Promise<void> {
    if (!this.chat) {
      this.error.set("Chat is not initialized. Please start a new conversation.");
      return;
    }

    try {
      const response: GenerateContentResponse = await this.chat.sendMessage({ message });
      this.lastMessage.set(response.text);
    } catch (e: any) {
      console.error("Error sending message to Gemini:", e);
      this.error.set(`Failed to get a response from the AI. ${e.message}`);
    }
  }

  parseScoreReport(reportText: string): ScoreReport | null {
    try {
      const report: ScoreReport = {
        overallBandScore: 'N/A',
        criteria: []
      };

      const overallMatch = reportText.match(/Overall Band Score:\s*([\d.]+)/);
      if (overallMatch) {
        report.overallBandScore = overallMatch[1];
      }

      const criteriaRegex = /\d\.\s(.*?)\s*Score:\s*([\s\S]*?)\s*Observation:\s*([\s\S]*?)\s*Improvement:\s*([\s\S]*?)(?=\n\d\.|\s*$)/g;
      let match;
      while ((match = criteriaRegex.exec(reportText)) !== null) {
        report.criteria.push({
          name: match[1].trim(),
          score: match[2].trim(),
          observation: match[3].trim(),
          improvement: match[4].trim(),
        });
      }

      return report.criteria.length === 4 ? report : null;
    } catch (e) {
      console.error("Failed to parse score report:", e);
      this.error.set("Could not parse the score report from the AI's response.");
      return null;
    }
  }
}
