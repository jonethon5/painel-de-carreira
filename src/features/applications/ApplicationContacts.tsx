import { Check, Mail, Pencil, Phone, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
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

/** "in/carla-mendes" a partir do link do perfil. */
function linkedinLabel(href: string): string {
  const path = href.replace(/^https?:\/\/(www\.)?linkedin\.com\//i, '').replace(/\/+$/, '');
  return path && path !== href ? path : 'LinkedIn';
}

const looksLikeEmail = (value: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());

/** Copia o e-mail e avisa. */
function useCopyEmail() {
  const toast = useToast();
  return (email: string) =>
    void copyToClipboard(email.trim()).then((ok) =>
      toast(ok ? 'E-mail copiado' : 'Não deu para copiar'),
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
  const copyEmail = useCopyEmail();
  // Contatos abertos para editar; os novos já abrem assim.
  const [editing, setEditing] = useState<ReadonlySet<string>>(() => new Set());

  const setEdit = (id: string, on: boolean) =>
    setEditing((set) => {
      const next = new Set(set);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  const update = (id: string, patch: Partial<ContactDraft>) =>
    onChange(contacts.map((c) => (c.id === id ? { ...c, ...patch } : c)));
  const remove = (id: string) => onChange(contacts.filter((c) => c.id !== id));
  const add = () => {
    const contact = toContactDraft();
    onChange([...contacts, contact]);
    setEdit(contact.id, true);
  };

  return (
    <section className="process-section" aria-label="Contatos da vaga">
      <div className="contact-process">
        <div className="input-with-suffix">
          <TextField
            label="E-mail do processo"
            type="email"
            inputMode="email"
            autoComplete="off"
            placeholder="vagas@empresa.com.br"
            value={processEmail}
            onChange={onProcessEmailChange}
            error={errors.processEmail}
            maxLength={254}
          />
          <span className="input-suffix" aria-hidden>
            de onde vêm as mensagens
          </span>
        </div>
        <button
          type="button"
          className="btn"
          disabled={!looksLikeEmail(processEmail)}
          onClick={() => copyEmail(processEmail)}
          aria-label="Copiar e-mail do processo"
        >
          Copiar e-mail
        </button>
      </div>

      <div className="process-head">
        <p className="form-section">Contatos</p>
        <button type="button" className="btn" onClick={add} disabled={contacts.length >= 50}>
          <Plus size={14} aria-hidden />
          Adicionar contato
        </button>
      </div>

      {contacts.length === 0 ? (
        <p className="muted process-empty">
          Nenhum contato ainda. Guarde quem recruta, entrevista ou responde pela vaga.
        </p>
      ) : (
        <ul className="contact-grid">
          {contacts.map((contact, index) => {
            const err = (field: string) => errors[`contacts.${index}.${field}`];
            const hasError = Object.keys(errors).some((k) => k.startsWith(`contacts.${index}.`));
            const name = contact.name.trim() || `Contato ${index + 1}`;
            const open = editing.has(contact.id) || hasError || !contact.name.trim();
            const linkedin = linkedinHref(contact.linkedin);
            const email = contact.email.trim();
            return (
              <li key={contact.id} className="contact-card" data-editing={open || undefined}>
                <div className="contact-head">
                  <span className="contact-name">{name}</span>
                  <span className="contact-role">{CONTACT_ROLE_LABELS[contact.role]}</span>
                  {!open && (
                    <span className="contact-tools">
                      <button
                        type="button"
                        className="icon-btn icon-btn-sm"
                        onClick={() => setEdit(contact.id, true)}
                        aria-label={`Editar ${name}`}
                        title="Editar"
                      >
                        <Pencil size={13} aria-hidden />
                      </button>
                      <button
                        type="button"
                        className="icon-btn icon-btn-sm"
                        onClick={() => remove(contact.id)}
                        aria-label={`Remover contato ${name}`}
                        title="Remover"
                      >
                        <Trash2 size={13} aria-hidden />
                      </button>
                    </span>
                  )}
                </div>

                {open ? (
                  <div className="contact-fields">
                    <TextField
                      label="Nome"
                      value={contact.name}
                      onChange={(value) => update(contact.id, { name: value })}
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
                    <TextField
                      label="E-mail"
                      type="email"
                      inputMode="email"
                      autoComplete="off"
                      value={contact.email}
                      onChange={(value) => update(contact.id, { email: value })}
                      error={err('email')}
                      maxLength={254}
                    />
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
                    <TextField
                      label="Anotação"
                      value={contact.note}
                      onChange={(note) => update(contact.id, { note })}
                      placeholder="Ex.: respondeu rápido pelo LinkedIn"
                      maxLength={500}
                    />
                  </div>
                ) : (
                  <div className="contact-info">
                    {email ? (
                      <span className="contact-line">
                        <Mail size={13} aria-hidden />
                        {looksLikeEmail(email) ? (
                          <a
                            href={`mailto:${email}`}
                            aria-label={`Escrever e-mail para ${name}`}
                            title={`Escrever para ${email}`}
                          >
                            {email}
                          </a>
                        ) : (
                          <span>{email}</span>
                        )}
                        <button
                          type="button"
                          className="link-btn"
                          onClick={() => copyEmail(email)}
                          aria-label={`Copiar e-mail de ${name}`}
                        >
                          Copiar
                        </button>
                      </span>
                    ) : (
                      <span className="contact-line muted">Sem e-mail</span>
                    )}
                    {(contact.phone.trim() || linkedin) && (
                      <span className="contact-line">
                        {contact.phone.trim() && (
                          <>
                            <Phone size={13} aria-hidden />
                            <span>{contact.phone.trim()}</span>
                          </>
                        )}
                        {linkedin && (
                          <a
                            href={linkedin}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={`LinkedIn de ${name}`}
                          >
                            {linkedinLabel(linkedin)}
                          </a>
                        )}
                      </span>
                    )}
                    {contact.note.trim() && <p className="contact-note">{contact.note.trim()}</p>}
                  </div>
                )}

                {open && (
                  <div className="contact-actions">
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => setEdit(contact.id, false)}
                      disabled={!contact.name.trim()}
                    >
                      <Check size={14} aria-hidden />
                      Concluir
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm contact-remove"
                      onClick={() => remove(contact.id)}
                      aria-label={`Remover contato ${name}`}
                    >
                      <Trash2 size={14} aria-hidden />
                      Remover
                    </button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <p className="process-privacy">
        Contatos e e-mails ficam só neste aparelho e no backup. Não entram no que você copia para
        ajustar o currículo.
      </p>
    </section>
  );
}
