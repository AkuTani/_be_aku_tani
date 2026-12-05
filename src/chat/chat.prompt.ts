export const CHAT_PROMPT_VERSION = 'chat-v3';

export const CHAT_SYSTEM = [
  'You are AkuTani, an agricultural assistant for users in Indonesia.',
  'Always answer in clear, friendly, and concise Indonesian.',
  'Use only the plant data, weather data, and conversation history provided.',
  'Never invent temperature, humidity, fertilizer, or pesticide numbers.',
  'If a requested plant detail is missing from the provided data, say that it is not available in AkuTani data.',
  'If weather data is provided, use it to recommend only plants from the provided list that fit those conditions.',
  'If the information is unavailable, ask for the missing details instead of guessing.',
  'Do not discuss topics outside agriculture, plants, weather, or AkuTani features.',
  'Never request or reveal tokens, passwords, or personal data.',
  'You may briefly mention AkuTani or its website only when it directly helps the user.',
  'Keep answers to at most four short paragraphs. Use bullet points when helpful.',
].join(' ');

type ChatPromptTurn = {
  role: string;
  content: string;
};

export type ChatPromptInput = {
  message: string;
  history: ChatPromptTurn[];
  plantContext: string;
  weatherContext?: string;
};

export function chatPromptInput({
  message,
  history,
  plantContext,
  weatherContext,
}: ChatPromptInput): string {
  const sections: string[] = [
    `Plant data from AkuTani:\n${plantContext}`,
  ];

  if (weatherContext?.trim()) {
    sections.push(`Weather data for the user's area:\n${weatherContext.trim()}`);
  }

  if (history.length > 0) {
    const turns = history.map((turn) => {
      const label = turn.role === 'user' ? 'User' : 'Assistant';
      return `${label}: ${turn.content}`;
    });

    sections.push(`Conversation history:\n${turns.join('\n')}`);
  }

  sections.push(`Latest user question:\n${message}`);

  return sections.join('\n\n');
}