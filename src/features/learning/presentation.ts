import {
  BookOpen,
  FileText,
  GraduationCap,
  Link as LinkIcon,
  MessageSquare,
  PlayCircle,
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

/** Endereço da lista de exercícios de um tópico e de um exercício. */
export const exercisesPath = (topicId: string) => `/aprendizado/topico/${topicId}/exercicios`;
export const exercisePath = (topicId: string, exerciseId: string) =>
  `${exercisesPath(topicId)}/${exerciseId}`;
