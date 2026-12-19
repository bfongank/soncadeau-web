import { useEffect, useRef, useState } from 'react';
import { ArrowLeftIcon, XMarkIcon } from '@heroicons/react/24/outline';
import { WHATSAPP_AGENTS } from '../config/site';
import { WhatsAppIcon } from './icons';

const DEFAULT_MESSAGE = 'Bonjour, j’ai une question à propos de Son Cadeau.';

const WhatsAppWidget = () => {
  const [isOpen, setIsOpen] = useState(false);
  const [message, setMessage] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(
    WHATSAPP_AGENTS.length === 1 ? WHATSAPP_AGENTS[0].id : null,
  );
  const widgetRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (widgetRef.current && !widgetRef.current.contains(event.target as Node)) setIsOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen]);

  // Aucun numéro configuré (VITE_WHATSAPP_*) : le widget n'est pas affiché.
  if (WHATSAPP_AGENTS.length === 0) return null;

  const agent = WHATSAPP_AGENTS.find((a) => a.id === selectedId);

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!agent) return;
    const text = encodeURIComponent(message.trim() || DEFAULT_MESSAGE);
    window.open(`https://wa.me/${agent.number}?text=${text}`, '_blank', 'noopener');
    setIsOpen(false);
    setMessage('');
  };

  return (
    <div ref={widgetRef} className="fixed bottom-5 right-5 z-50">
      {isOpen && (
        <div className="absolute bottom-16 right-0 w-[min(20rem,calc(100vw-2.5rem))] overflow-hidden rounded-xl bg-white shadow-xl ring-1 ring-black/5">
          <div className="bg-green-500 p-4 text-white">
            <p className="text-base font-bold">Discutez avec notre équipe</p>
            <p className="text-sm text-green-50">Nous répondons sur WhatsApp</p>
          </div>

          {!agent ? (
            <div className="space-y-1 p-3">
              {WHATSAPP_AGENTS.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => setSelectedId(a.id)}
                  className="flex w-full items-center gap-3 rounded-lg p-3 text-left transition-colors hover:bg-gray-100"
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-green-100 font-semibold text-green-700">
                    {a.name.charAt(0)}
                  </span>
                  <span>
                    <span className="block text-sm font-medium text-gray-900">{a.name}</span>
                    <span className="block text-xs text-gray-500">{a.description}</span>
                  </span>
                </button>
              ))}
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="p-4">
              <div className="mb-3 flex items-center gap-2">
                {WHATSAPP_AGENTS.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setSelectedId(null)}
                    className="text-gray-500 hover:text-gray-700"
                    aria-label="Choisir un autre interlocuteur"
                  >
                    <ArrowLeftIcon className="h-5 w-5" />
                  </button>
                )}
                <div>
                  <p className="text-sm font-medium text-gray-900">{agent.name}</p>
                  <p className="text-xs text-gray-500">{agent.description}</p>
                </div>
              </div>
              <label htmlFor="whatsapp-message" className="field-label">
                Votre message
              </label>
              <textarea
                id="whatsapp-message"
                rows={3}
                className="field mb-3"
                placeholder={DEFAULT_MESSAGE}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
              />
              <button type="submit" className="btn w-full bg-green-500 text-white hover:bg-green-600">
                <WhatsAppIcon className="h-5 w-5" />
                Ouvrir WhatsApp
              </button>
            </form>
          )}
        </div>
      )}

      <button
        type="button"
        onClick={() => setIsOpen((open) => !open)}
        className="flex h-14 w-14 items-center justify-center rounded-full bg-green-500 text-white shadow-lg transition-colors hover:bg-green-600"
        aria-label={isOpen ? 'Fermer la discussion WhatsApp' : 'Discuter sur WhatsApp'}
      >
        {isOpen ? <XMarkIcon className="h-7 w-7" /> : <WhatsAppIcon className="h-7 w-7" />}
      </button>
    </div>
  );
};

export default WhatsAppWidget;
