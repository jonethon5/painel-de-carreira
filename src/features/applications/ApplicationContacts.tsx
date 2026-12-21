import { Copy, ExternalLink, Mail, Plus, Trash2 } from 'lucide-react';
import { useToast } from '../../app/contexts';
import { copyToClipboard } from '../../components/clipboard';
import { SelectField, TextField } from '../../components/fields';
import { linkedinHref } from '../../domain/contacts';
import { CONTACT_ROLE_LABELS, CONTACT_ROLES } from '../../domain/enums';
import { toContactDraft, type ContactDraft } from './processDrafts';

interface ApplicationContactsProps {
  contacts: ContactDraft[];
  processEmail: string;
  errors: Record<string, string>;
  onChange: (contacts: ContactDraft[]) => void;
  onProcessEmailChange: (value: string) => void;
}

const looksLikeEmail = (value: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());

/** Botão de copiar e-mail com aviso. */
function CopyEmail({ email, label }: { email: string; label: string }) {
  const toast = useToast();
  return (
    <button
      type="button"
      className="btn btn-sm"
      disabled={!looksLikeEmail(email)}
      onClick={() =>
        void copyToClipboard(email.trim()).then((ok) =>
          toast(ok ? 'E-mail copiado' : 'Não deu para copiar'),
        )
      }
      aria-label={label}
    >
      <Copy size={13} aria-hidden />
      Copiar e-mail
    </button>
  );
}

/** Pessoas da vaga e o e-mail do processo. Ficam só no aparelho e no backup. */
export function ApplicationContacts({
  contacts,
  processEmail,
  errors,
  onChange,
  onProcessEmailChange,
}: ApplicationContactsProps) {
  const update = (id: string, patch: Partial<ContactDraft>) =>
    onChange(contacts.map((c) => (c.id === id ? { ...c, ...patch } : c)));
  const remove = (id: string) => onChange(contacts.filter((c) => c.id !== id));

  return (
    <section className="process-section" aria-labelledby="contacts-title">
      <p className="form-section" id="contacts-title">
        Contatos
      </p>
      <div className="contact-process">
        <TextField
          label="E-mail do processo"
          type="email"
          inputMode="email"
          autoComplete="off"
          placeholder="vagas@empresa.com.br"
          value={processEmail}
          onChange={onProcessEmailChange}
          error={errors.processEmail}
          hint="Para onde mandar dúvidas e documentos."
          maxLength={254}
        />
        <CopyEmail email={processEmail} label="Copiar e-mail do processo" />
      </div>

      {contacts.length === 0 ? (
        <p className="muted process-empty">Nenhum contato ainda.</p>
      ) : (
        <ul className="contact-list">
          {contacts.map((contact, index) => {
            const err = (field: string) => errors[`contacts.${index}.${field}`];
            const name = contact.name.trim() || `Contato ${index + 1}`;
            const linkedin = linkedinHref(contact.linkedin);
            return (
              <li key={contact.id} className="contact-item">
                <div className="contact-head">
                  <span className="contact-name">{name}</span>
                  <span className="muted">{CONTACT_ROLE_LABELS[contact.role]}</span>
                  <span className="end">
                    {looksLikeEmail(contact.email) && (
                      <a
                        className="icon-btn icon-btn-sm"
                        href={`mailto:${contact.email.trim()}`}
                        title={`Escrever para ${contact.email.trim()}`}
                        aria-label={`Escrever e-mail para ${name}`}
                      >
                        <Mail size={14} aria-hidden />
                      </a>
                    )}
                    {linkedin && (
                      <a
                        className="icon-btn icon-btn-sm"
                        href={linkedin}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`LinkedIn de ${name}`}
                      >
                        <ExternalLink size={14} aria-hidden />
                      </a>
                    )}
                    <button
                      type="button"
                      className="icon-btn icon-btn-sm"
                      onClick={() => remove(contact.id)}
                      aria-label={`Remover contato ${name}`}
                    >
                      <Trash2 size={14} aria-hidden />
                    </button>
                  </span>
                </div>
                <div className="form-row">
                  <TextField
                    label="Nome"
                    value={contact.name}
                    onChange={(name) => update(contact.id, { name })}
                    error={err('name')}
                    autoComplete="off"
                    maxLength={120}
                    required
                  />
                  <SelectField
                    label="Cargo ou papel"
                    value={contact.role}
                    onChange={(role) => update(contact.id, { role })}
                    options={CONTACT_ROLES}
                    labels={CONTACT_ROLE_LABELS}
                  />
                </div>
                <div className="contact-email">
                  <TextField
                    label="E-mail"
                    type="email"
                    inputMode="email"
                    autoComplete="off"
                    value={contact.email}
                    onChange={(email) => update(contact.id, { email })}
                    error={err('email')}
                    maxLength={254}
                  />
                  <CopyEmail email={contact.email} label={`Copiar e-mail de ${name}`} />
                </div>
                <div className="form-row">
                  <TextField
                    label="Telefone ou WhatsApp (opcional)"
                    type="tel"
                    inputMode="tel"
                    autoComplete="off"
                    value={contact.phone}
                    onChange={(phone) => update(contact.id, { phone })}
                    maxLength={40}
                  />
                  <TextField
                    label="LinkedIn (opcional)"
                    autoComplete="off"
                    placeholder="linkedin.com/in/…"
                    value={contact.linkedin}
                    onChange={(value) => update(contact.id, { linkedin: value })}
                    maxLength={300}
                  />
                </div>
                <TextField
                  label="Anotação"
                  value={contact.note}
                  onChange={(note) => update(contact.id, { note })}
                  placeholder="Ex.: respondeu rápido pelo LinkedIn"
                  maxLength={500}
                />
              </li>
            );
          })}
        </ul>
      )}
      <button
        type="button"
        className="btn btn-sm process-add"
        onClick={() => onChange([...contacts, toContactDraft()])}
        disabled={contacts.length >= 50}
      >
        <Plus size={14} aria-hidden />
        Adicionar contato
      </button>
      <span className="field-hint">
        Contatos e e-mails ficam só neste aparelho e no backup. Não entram no que você copia para
        ajustar o currículo.
      </span>
    </section>
  );
}
