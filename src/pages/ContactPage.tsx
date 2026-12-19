import { useState } from 'react';
import { EnvelopeIcon } from '@heroicons/react/24/outline';
import { FacebookIcon, InstagramIcon, WhatsAppIcon } from '../components/icons';
import { SITE, WHATSAPP_AGENTS } from '../config/site';

const ContactPage = () => {
  const [name, setName] = useState('');
  const [message, setMessage] = useState('');

  const channels = [
    ...WHATSAPP_AGENTS.map((agent) => ({
      key: agent.id,
      icon: WhatsAppIcon,
      title: `WhatsApp — ${agent.name}`,
      text: agent.description,
      href: `https://wa.me/${agent.number}`,
    })),
    ...(SITE.contactEmail
      ? [{ key: 'email', icon: EnvelopeIcon, title: 'E-mail', text: SITE.contactEmail, href: `mailto:${SITE.contactEmail}` }]
      : []),
    { key: 'facebook', icon: FacebookIcon, title: 'Facebook', text: 'Écrivez-nous sur notre page', href: SITE.facebook },
    { key: 'instagram', icon: InstagramIcon, title: 'Instagram', text: 'Suivez nos réalisations', href: SITE.instagram },
  ];

  // Le formulaire prépare un e-mail dans la messagerie du visiteur.
  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const subject = encodeURIComponent(`Message de ${name.trim()} — Son Cadeau`);
    const body = encodeURIComponent(message.trim());
    window.location.href = `mailto:${SITE.contactEmail}?subject=${subject}&body=${body}`;
  };

  return (
    <div className="container max-w-4xl py-12">
      <div className="mb-10 text-center">
        <h1 className="page-title mb-3">Contactez-nous</h1>
        <p className="mx-auto max-w-2xl text-gray-600">
          Une question, une demande particulière ou un retour sur votre commande ? Nous sommes à votre écoute.
        </p>
      </div>

      <div className={`grid gap-8 ${SITE.contactEmail ? 'md:grid-cols-2' : ''}`}>
        {SITE.contactEmail && (
          <form onSubmit={handleSubmit} className="card space-y-4 p-6">
            <h2 className="text-lg font-bold">Envoyez-nous un message</h2>
            <div>
              <label htmlFor="contact-name" className="field-label">Votre nom</label>
              <input id="contact-name" type="text" className="field" value={name} onChange={(e) => setName(e.target.value)} required />
            </div>
            <div>
              <label htmlFor="contact-message" className="field-label">Votre message</label>
              <textarea id="contact-message" rows={6} className="field" value={message} onChange={(e) => setMessage(e.target.value)} required />
            </div>
            <button type="submit" className="btn btn-primary w-full">
              Écrire l'e-mail
            </button>
            <p className="text-xs text-gray-500">Votre messagerie s'ouvre avec le message prêt à être envoyé.</p>
          </form>
        )}

        <ul className={`grid gap-4 ${SITE.contactEmail ? '' : 'sm:grid-cols-2'}`}>
          {channels.map(({ key, icon: Icon, title, text, href }) => (
            <li key={key}>
              <a
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                className="card flex items-center gap-4 p-5 transition-shadow hover:shadow-md"
              >
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-pink-100 text-primary">
                  <Icon className="h-6 w-6" />
                </span>
                <span className="min-w-0">
                  <span className="block font-semibold text-gray-900">{title}</span>
                  <span className="block truncate text-sm text-gray-600">{text}</span>
                </span>
              </a>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
};

export default ContactPage;
