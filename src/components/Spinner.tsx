const Spinner = ({ label, className = 'py-16' }: { label?: string; className?: string }) => (
  <div className={`flex flex-col items-center justify-center gap-3 text-gray-500 ${className}`} role="status">
    <div className="h-10 w-10 animate-spin rounded-full border-4 border-primary border-t-transparent" />
    <span className={label ? 'text-sm' : 'sr-only'}>{label || 'Chargement…'}</span>
  </div>
);

export default Spinner;
