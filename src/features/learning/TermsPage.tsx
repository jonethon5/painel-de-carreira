import { GraduationCap } from 'lucide-react';
import { Topbar } from '../../components/Topbar';
import { TermList } from './TermList';

/** Glossário: o significado das palavras que aparecem no trabalho, em vagas e entrevistas. */
export function TermsPage() {
  return (
    <>
      <Topbar
        crumbs={[
          {
            label: 'Aprendizado',
            to: '/aprendizado',
            icon: <GraduationCap size={14} aria-hidden />,
          },
          { label: 'Termos' },
        ]}
      />
      <TermList />
    </>
  );
}
