import {
  BookOpen,
  FileText,
  GraduationCap,
  Link as LinkIcon,
  MessageSquare,
  PlayCircle,
  Sparkles,
  type LucideIcon,
} from 'lucide-react';
import type { StatusKind } from '../../components/StatusIcon';
import type { LinkKind, TopicStatus, TrackColor } from '../../domain/enums';

export const TOPIC_STATUS_ICON: Record<TopicStatus, StatusKind> = {
  not_started: 'todo',
  studying: 'doing',
  practicing: 'review',
  mastered: 'done',
};

export const LINK_KIND_ICON: Record<LinkKind, LucideIcon> = {
  youtube: PlayCircle,
  chatgpt: MessageSquare,
  gemini: Sparkles,
  claude: MessageSquare,
  ai: MessageSquare,
  video: PlayCircle,
  course: GraduationCap,
  article: FileText,
  docs: BookOpen,
  other: LinkIcon,
};

export function trackColor(color: TrackColor): string {
  return `var(--c-${color})`;
}

/** Endereço da aba de exercícios da trilha e de um exercício. */
export const trackExercisesPath = (trackId: string) =>
  `/aprendizado/trilha/${trackId}?aba=exercicios`;
export const exercisePath = (exerciseId: string) => `/aprendizado/exercicio/${exerciseId}`;
export const topicPath = (topicId: string) => `/aprendizado/topico/${topicId}`;
export const termsPath = '/aprendizado/termos';
/** Aba de termos da trilha. */
export const trackTermsPath = (trackId: string) => `/aprendizado/trilha/${trackId}?aba=termos`;
export const termPath = (termId: string) => `/aprendizado/termos/${termId}`;
