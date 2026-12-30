import React, { useState } from 'react';
import {
  CheckCircle2,
  CloudSun,
  Download,
  Layers,
  Share,
  ShieldCheck,
  Shirt,
  Smartphone,
} from 'lucide-react';
import { EditorialDialog } from '../../components/EditorialDialog.tsx';
import { useInstallPrompt } from './useInstallPrompt.ts';

interface OnboardingDialogProps {
  open: boolean;
  onComplete: () => void;
}

export const OnboardingDialog: React.FC<OnboardingDialogProps> = ({ open, onComplete }) => {
  const [step, setStep] = useState<0 | 1 | 2>(0);
  const install = useInstallPrompt();

  const handleClose = () => {
    setStep(0);
    onComplete();
  };

  return (
    <EditorialDialog
      open={open}
      title="Dolabım AI'a Hoş Geldiniz"
      subtitle={`Hızlı Başlangıç Rehberi · Adım ${step + 1} / 3`}
      onClose={handleClose}
      maxWidthClass="max-w-xl"
      footer={
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={handleClose}
            className="inline-flex min-h-11 items-center rounded-lg px-3.5 text-xs sm:text-sm font-medium text-[var(--ink-muted)] hover:bg-[#F3F1EC] hover:text-[var(--ink-primary)] cursor-pointer"
          >
            Rehberi Atla
          </button>

          <div className="flex items-center gap-2">
            {step > 0 && (
              <button
                type="button"
                onClick={() => setStep((s) => (s === 2 ? 1 : 0))}
                className="inline-flex min-h-11 items-center rounded-lg border border-[var(--border-hairline)] bg-white px-4 text-sm font-medium text-[var(--ink-primary)] hover:bg-[#F3F1EC] cursor-pointer"
              >
                Geri
              </button>
            )}
            {step < 2 ? (
              <button
                type="button"
                onClick={() => setStep((s) => (s === 0 ? 1 : 2))}
                className="inline-flex min-h-11 items-center rounded-lg bg-[var(--accent-primary)] px-5 text-sm font-medium text-white hover:opacity-92 cursor-pointer"
              >
                İleri
              </button>
            ) : (
              <button
                type="button"
                onClick={handleClose}
                className="inline-flex min-h-11 items-center rounded-lg bg-[var(--accent-primary)] px-5 text-sm font-medium text-white hover:opacity-92 cursor-pointer"
              >
                Dolabıma Başla
              </button>
            )}
          </div>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        {/* Adım Göstergesi */}
        <div className="grid grid-cols-3 gap-2" aria-hidden="true">
          {[0, 1, 2].map((idx) => (
            <div
              key={idx}
              className={`h-1.5 rounded-full transition-colors ${
                idx <= step ? 'bg-[var(--accent-primary)]' : 'bg-[#E5E3DC]'
              }`}
            />
          ))}
        </div>

        {step === 0 && (
          <div className="space-y-3.5 py-1">
            <div className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-[#F3F1EC] text-[var(--accent-primary)]">
              <Shirt className="h-5 w-5" />
            </div>
            <h2 className="font-editorial text-xl sm:text-2xl text-[var(--ink-primary)]">
              1. Mevcut Kıyafetlerinizi Hızla Dijitalleştirin
            </h2>
            <p className="text-sm leading-relaxed text-[var(--ink-secondary)]">
              Uygulamayı hemen deneyebilmeniz için <strong>12 parçalık örnek erkek gardırop kataloğu</strong> hazır yüklü gelir. Kendi kıyafetlerinizi eklerken:
            </p>
            <ul className="space-y-2 text-xs sm:text-sm text-[var(--ink-secondary)]">
              <li className="flex items-start gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-[var(--accent-warm)]" />
                <span>Telefon kamerasıyla veya galeriden tekli/toplu fotoğraf yükleyin; baskın renk otomatik algılanır.</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-[var(--accent-warm)]" />
                <span><strong>Kesim Stüdyosu</strong> arka planı cihaz içinde ücretsiz temizler; tek tık <em>Otomatik Hizala</em> ve <em>Sil/Geri Getir</em> fırçasıyla kesimi kusursuzlaştırabilirsiniz.</span>
              </li>
            </ul>
          </div>
        )}

        {step === 1 && (
          <div className="space-y-3.5 py-1">
            <div className="flex items-center gap-2">
              <div className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-[#F3F1EC] text-[var(--accent-primary)]">
                <CloudSun className="h-5 w-5" />
              </div>
              <div className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-[#F3F1EC] text-[var(--accent-primary)]">
                <Layers className="h-5 w-5" />
              </div>
            </div>
            <h2 className="font-editorial text-xl sm:text-2xl text-[var(--ink-primary)]">
              2. Hava Durumuna Göre Kombin &amp; Akıllı Yıkama Takibi
            </h2>
            <p className="text-sm leading-relaxed text-[var(--ink-secondary)]">
              Dolap ekranındaki <strong>&ldquo;Bugün Ne Giysem?&rdquo;</strong> kartı konumunuza veya seçtiğiniz şehre göre günlük hava durumunu çeker:
            </p>
            <ul className="space-y-2 text-xs sm:text-sm text-[var(--ink-secondary)]">
              <li className="flex items-start gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-[var(--accent-warm)]" />
                <span>Sıcaklık, yağış ve rüzgâra göre en uygun katmanları ve ayakkabıyı gerekçesiyle önerir.</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-[var(--accent-warm)]" />
                <span><strong>Kirlilik &amp; Bakım Tahmini:</strong> Parçaların ne sıklıkta ve ne kadar sıcak/yağışlı havada giyildiğine göre yıkama veya havalandırma zamanını hesaplar.</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-[var(--accent-warm)]" />
                <span><strong>Stüdyo</strong> sekmesinde birden fazla parçayı tek seferde seçip beyaz tuvalde oranlı dizilim şablonlarıyla düzenleyebilirsiniz.</span>
              </li>
            </ul>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-3.5 py-1">
            <div className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-[#F3F1EC] text-[var(--accent-primary)]">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <h2 className="font-editorial text-xl sm:text-2xl text-[var(--ink-primary)]">
              3. Tam Gizlilik, Tek Dosya Yedek &amp; Uygulama Kurulumu
            </h2>
            <p className="text-sm leading-relaxed text-[var(--ink-secondary)]">
              Üyelik veya ücretli abonelik yoktur. Fotoğraflarınız yalnızca bu cihazın tarayıcı hafızasında kalır. Cihaz değiştirirken <strong>Profil → Tam Yedek İndir (.dolabim.zip)</strong> ile tüm dolabınızı tek dosyada taşıyabilirsiniz.
            </p>

            {/* PWA Kurulum Kartı */}
            <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas-editorial)] p-4 space-y-2.5">
              <div className="flex items-center gap-2 text-sm font-medium text-[var(--ink-primary)]">
                <Smartphone className="h-4 w-4 text-[var(--accent-warm)]" />
                <span>Telefonunuza veya Bilgisayarınıza Kurun (PWA)</span>
              </div>

              {install.isStandalone || install.installedJustNow ? (
                <p className="text-xs text-[#1F6A4A] font-medium">
                  Uygulama cihazınıza kurulu — çevrimdışı olarak da tam ekran kullanabilirsiniz.
                </p>
              ) : install.canPromptNative ? (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <p className="text-xs text-[var(--ink-secondary)]">
                    Tarayıcı çubuğu olmadan tam ekran ve çevrimdışı açmak için tek dokunuşla yükleyin.
                  </p>
                  <button
                    type="button"
                    onClick={() => void install.triggerInstall()}
                    className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-lg bg-[var(--accent-primary)] px-4 text-xs font-medium text-white cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Uygulamayı Yükle
                  </button>
                </div>
              ) : install.isIosSafari ? (
                <p className="text-xs leading-relaxed text-[var(--ink-secondary)] flex items-start gap-2">
                  <Share className="h-4 w-4 shrink-0 mt-0.5 text-[var(--accent-primary)]" />
                  <span>
                    iPhone/iPad&apos;de Safari alt çubuğundaki <strong>Paylaş</strong> simgesine dokunup <strong>&ldquo;Ana Ekrana Ekle&rdquo;</strong> seçeneğini kullanın.
                  </span>
                </p>
              ) : (
                <p className="text-xs leading-relaxed text-[var(--ink-secondary)]">
                  Tarayıcınızın adres çubuğundaki <strong>Uygulamayı Yükle</strong> simgesinden veya menüdeki <strong>&ldquo;Ana ekrana ekle&rdquo;</strong> seçeneğinden kurabilirsiniz.
                </p>
              )}
            </div>
          </div>
        )}
      </div>
    </EditorialDialog>
  );
};
