import { useData } from '../../app/contexts';
import { byName, termLabel } from '../../domain/terms';
import { LinkPanel } from './LinkPanel';
import { termPath } from './presentation';
import { useTermActions } from './useTermActions';

/** "Termos relacionados" na página do tópico ou do exercício, com link para o glossário. */
export function RelatedTermsPanel({
  field,
  id,
}: {
  field: 'topicIds' | 'exerciseIds';
  id: string;
}) {
  const { terms } = useData();
  const actions = useTermActions();
  const linked = terms.filter((t) => t[field].includes(id)).sort(byName);
  return (
    <LinkPanel
      title="Termos relacionados"
      emptyText="Nenhum termo do glossário ligado ainda."
      linked={linked.map((t) => ({ id: t.id, label: termLabel(t), to: termPath(t.id) }))}
      options={[...terms].sort(byName).map((t) => ({ id: t.id, label: t.name }))}
      onLink={(termId) => actions.setLink(termId, field, id, true)}
      onUnlink={(termId) => actions.setLink(termId, field, id, false)}
      onCreate={(name) => actions.linkByName(field, id, name)}
      placeholder="Procurar termo ou criar um novo"
      createLabel="Criar termo"
      unlinkLabel={(label) => `Tirar ${label} dos termos relacionados`}
    />
  );
}
