import React, { useEffect, useRef, useState } from 'react';

interface DigitalStampModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultSchoolName?: string;
  defaultOfficeLabel?: string;
  onStampedExport?: (dataUrl: string) => void;
}

export const DigitalStampModal: React.FC<DigitalStampModalProps> = ({
  isOpen,
  onClose,
  defaultSchoolName = 'MWIVONA COMPREHENSIVE SCHOOL',
  defaultOfficeLabel = 'OFFICE OF THE HEADTEACHER',
  onStampedExport,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [schoolName, setSchoolName] = useState(defaultSchoolName);
  const [officeLabel, setOfficeLabel] = useState(defaultOfficeLabel);
  const [stampDate, setStampDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [stampColor, setStampColor] = useState<'#1d4ed8' | '#b91c1c' | '#047857'>('#1d4ed8');
  const [stampX, setStampX] = useState(72); // % from left
  const [stampY, setStampY] = useState(76); // % from top
  const [stampScale, setStampScale] = useState(1);
  const [docImage, setDocImage] = useState<HTMLImageElement | null>(null);
  const [docName, setDocName] = useState<string>('');

  useEffect(() => {
    if (!isOpen) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const width = 760;
    const height = 520;
    canvas.width = width;
    canvas.height = height;

    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, width, height);

    if (docImage) {
      const scale = Math.min(width / docImage.width, height / docImage.height);
      const drawW = docImage.width * scale;
      const drawH = docImage.height * scale;
      ctx.drawImage(docImage, (width - drawW) / 2, (height - drawH) / 2, drawW, drawH);
    } else {
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 2;
      ctx.strokeRect(36, 36, width - 72, height - 72);
      ctx.fillStyle = '#334155';
      ctx.font = 'bold 20px sans-serif';
      ctx.fillText(schoolName, 68, 92);
      ctx.fillStyle = '#64748b';
      ctx.font = '13px sans-serif';
      ctx.fillText('Upload a document image above to preview & apply official rubber stamp.', 68, 124);
      for (let i = 0; i < 8; i++) {
        ctx.fillStyle = '#e2e8f0';
        ctx.fillRect(68, 165 + i * 28, width - 170 - (i % 3) * 60, 8);
      }
    }

    // Draw official rubber stamp overlay
    const cx = (stampX / 100) * width;
    const cy = (stampY / 100) * height;
    const radius = 78 * stampScale;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-0.14);
    ctx.globalAlpha = 0.85;
    ctx.strokeStyle = stampColor;
    ctx.fillStyle = stampColor;

    ctx.lineWidth = 4 * stampScale;
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.stroke();

    ctx.lineWidth = 1.5 * stampScale;
    ctx.beginPath();
    ctx.arc(0, 0, radius - 9 * stampScale, 0, Math.PI * 2);
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.font = `bold ${Math.round(10 * stampScale)}px sans-serif`;
    ctx.fillText(schoolName.slice(0, 28), 0, -radius * 0.35);

    ctx.font = `bold ${Math.round(13 * stampScale)}px sans-serif`;
    ctx.fillText('OFFICIAL STAMP', 0, 4);

    ctx.font = `${Math.round(9.5 * stampScale)}px sans-serif`;
    ctx.fillText(officeLabel.slice(0, 28), 0, radius * 0.32);
    ctx.fillText(stampDate, 0, radius * 0.58);
    ctx.restore();
  }, [isOpen, docImage, schoolName, officeLabel, stampDate, stampColor, stampX, stampY, stampScale]);

  if (!isOpen) return null;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setDocName(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => setDocImage(img);
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  };

  const handleDownload = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dataUrl = canvas.toDataURL('image/png');
    onStampedExport?.(dataUrl);
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = `stamped-${docName || 'document'}.png`;
    link.click();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-3 overflow-y-auto">
      <div className="bg-white rounded-2xl border border-slate-200 max-w-4xl w-full p-4 space-y-4 shadow-xl">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold text-slate-900">Digital Rubber-Stamp Overlay</h3>
            <p className="text-xs text-slate-500">
              Stamp report cards, letters, or verification sheets with official school ink.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-2.5 py-1 text-xs font-semibold rounded-lg border border-slate-300 cursor-pointer"
          >
            Close
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
          <label className="space-y-1">
            <span className="font-semibold text-slate-700">Document Image</span>
            <input
              type="file"
              accept="image/*"
              onChange={handleFileChange}
              className="block w-full text-[11px] border border-slate-300 rounded-lg p-1.5"
            />
          </label>
          <label className="space-y-1">
            <span className="font-semibold text-slate-700">Office / Title</span>
            <input
              type="text"
              value={officeLabel}
              onChange={(e) => setOfficeLabel(e.target.value)}
              className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg"
            />
          </label>
          <label className="space-y-1">
            <span className="font-semibold text-slate-700">Stamp Date</span>
            <input
              type="date"
              value={stampDate}
              onChange={(e) => setStampDate(e.target.value)}
              className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg"
            />
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs">
          <div className="flex items-center gap-1.5">
            <span className="font-semibold text-slate-700">Ink:</span>
            {(
              [
                { label: 'Blue', hex: '#1d4ed8' },
                { label: 'Red', hex: '#b91c1c' },
                { label: 'Green', hex: '#047857' },
              ] as const
            ).map((ink) => (
              <button
                key={ink.hex}
                type="button"
                onClick={() => setStampColor(ink.hex)}
                className={`px-2.5 py-1 rounded-md border cursor-pointer ${
                  stampColor === ink.hex ? 'border-slate-900 font-bold' : 'border-slate-200'
                }`}
                style={{ color: ink.hex }}
              >
                {ink.label}
              </button>
            ))}
          </div>

          <label className="flex items-center gap-1.5">
            <span>X:</span>
            <input
              type="range"
              min={15}
              max={88}
              value={stampX}
              onChange={(e) => setStampX(Number(e.target.value))}
            />
          </label>

          <label className="flex items-center gap-1.5">
            <span>Y:</span>
            <input
              type="range"
              min={15}
              max={85}
              value={stampY}
              onChange={(e) => setStampY(Number(e.target.value))}
            />
          </label>

          <label className="flex items-center gap-1.5">
            <span>Size:</span>
            <input
              type="range"
              min={0.65}
              max={1.45}
              step={0.05}
              value={stampScale}
              onChange={(e) => setStampScale(Number(e.target.value))}
            />
          </label>
        </div>

        <div className="border border-slate-200 rounded-xl overflow-hidden bg-slate-100">
          <canvas ref={canvasRef} className="w-full h-auto block" />
        </div>

        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={() => setSchoolName(defaultSchoolName)}
            className="px-3 py-1.5 text-xs rounded-lg border border-slate-300 cursor-pointer"
          >
            Reset School Name
          </button>
          <button
            type="button"
            onClick={handleDownload}
            className="px-4 py-1.5 text-xs font-semibold rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 cursor-pointer"
          >
            Download Stamped PNG
          </button>
        </div>
      </div>
    </div>
  );
};
