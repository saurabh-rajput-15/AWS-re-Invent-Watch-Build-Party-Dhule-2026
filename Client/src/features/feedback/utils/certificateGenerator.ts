import { formatTitleCaseName } from '../../../utils/formatters';

export interface CertificateData {
  certificateId: string;
  registrationId: string;
  fullName: string;
  builderId: string;
  college: string;
  issuedAt: string;
}

// Logical layout space (2000x1414) rendered at 2x (4000x2828 4K Ultra-HD) for crisp zoom
const LOGICAL_WIDTH = 2000;
const LOGICAL_HEIGHT = 1414;
const DPR_SCALE = 2;

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function drawContainedImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | null,
  boxX: number,
  boxY: number,
  boxW: number,
  boxH: number,
  align: 'left' | 'center' | 'right' = 'center'
) {
  if (!img || !img.naturalWidth || !img.naturalHeight) return;
  const scale = Math.min(boxW / img.naturalWidth, boxH / img.naturalHeight);
  const drawW = img.naturalWidth * scale;
  const drawH = img.naturalHeight * scale;
  let drawX = boxX + (boxW - drawW) / 2;
  if (align === 'left') drawX = boxX;
  if (align === 'right') drawX = boxX + (boxW - drawW);
  const drawY = boxY + (boxH - drawH) / 2;
  ctx.drawImage(img, drawX, drawY, drawW, drawH);
}

function drawFitCenteredText(
  ctx: CanvasRenderingContext2D,
  text: string,
  cx: number,
  y: number,
  maxWidth: number,
  initialSize: number,
  minSize: number,
  fontTemplate: (size: number) => string
): number {
  let size = initialSize;
  ctx.font = fontTemplate(size);
  while (size > minSize && ctx.measureText(text).width > maxWidth) {
    size -= 2;
    ctx.font = fontTemplate(size);
  }
  ctx.textAlign = 'center';
  ctx.fillText(text, cx, y);
  return Math.min(ctx.measureText(text).width, maxWidth);
}

function formatIssuedDate(iso: string): string {
  try {
    const parsed = new Date(iso);
    if (Number.isNaN(parsed.getTime())) return '04 December 2026';
    return parsed.toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'long',
      year: 'numeric',
    });
  } catch {
    return '04 December 2026';
  }
}

export async function generateCertificatePng(data: CertificateData): Promise<string> {
  if (typeof document !== 'undefined' && document.fonts) {
    try {
      await Promise.all([
        document.fonts.load('400 88px "Mrs Saint Delafield"'),
        document.fonts.load('400 92px "Great Vibes"'),
        document.fonts.load('800 62px "Schibsted Grotesk"'),
        document.fonts.load('500 22px "IBM Plex Mono"'),
      ]);
      await document.fonts.ready;
    } catch {
      // Proceed gracefully with fallback fonts if browser blocks dynamic load
    }
  }

  const [
    reinventLogo,
    builderLogo,
    hackmambaLogo,
    arifLogo,
    pic1,
    pic2,
    pic3,
    pic4,
    pic5,
    pic6,
    pic7,
    pic8,
    pic9,
    pic10,
    pic11,
    pic12,
  ] = await Promise.all([
    loadImage('/AWS_reinvent-dark.png'),
    loadImage('/AWS_Builder.png'),
    loadImage('/Hackmamba-white.png'),
    loadImage('/ARIF-white.png'),
    loadImage('/logo/Picture1.png'),
    loadImage('/logo/Picture2.png'),
    loadImage('/logo/Picture3.png'),
    loadImage('/logo/Picture4.png'),
    loadImage('/logo/Picture5.png'),
    loadImage('/logo/Picture6.png'),
    loadImage('/logo/Picture7.png'),
    loadImage('/logo/Picture8.png'),
    loadImage('/logo/Picture9.png'),
    loadImage('/logo/Picture10.png'),
    loadImage('/logo/Picture11.png'),
    loadImage('/logo/Picture12.png'),
  ]);

  const canvas = document.createElement('canvas');
  canvas.width = LOGICAL_WIDTH * DPR_SCALE;
  canvas.height = LOGICAL_HEIGHT * DPR_SCALE;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not initialize 2D canvas context.');
  }

  ctx.scale(DPR_SCALE, DPR_SCALE);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  const WIDTH = LOGICAL_WIDTH;
  const HEIGHT = LOGICAL_HEIGHT;
  const MARGIN = 120;
  const RIGHT = WIDTH - MARGIN; // 1880
  const cx = WIDTH / 2; // 1000

  // 1. Pure Black AWS re:Invent Theme Background
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  // 2. Top Header Band (Consistent Left/Right 120px Grid + Enlarged SBG Logo)
  // Top-Left: Official Event Logo
  drawContainedImage(ctx, reinventLogo, MARGIN, 34, 345, 124, 'left');

  // Center Pill Badge (centered strictly on cx = 1000)
  const pillW = 496;
  const pillH = 52;
  const pillX = cx - pillW / 2;
  const pillY = 72;
  drawRoundedRectPath(ctx, pillX, pillY, pillW, pillH, 26);
  ctx.fillStyle = '#000000';
  ctx.fill();
  ctx.strokeStyle = '#3A3A40';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(pillX + 32, pillY + pillH / 2, 6, 0, Math.PI * 2);
  ctx.fillStyle = '#FF6201';
  ctx.fill();

  ctx.font = '500 16.5px "IBM Plex Mono", "JetBrains Mono", monospace';
  ctx.fillStyle = '#FFFFFF';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('OFFICIAL VERIFIED CREDENTIAL • 2026', cx + 10, pillY + pillH / 2 + 1);
  ctx.textBaseline = 'alphabetic';

  // Top-Right: Official Host SBG Logo (Large & aligned flush with right margin 1880)
  ctx.font = '500 14px "IBM Plex Mono", "JetBrains Mono", monospace';
  ctx.fillStyle = '#A7A7AD';
  ctx.textAlign = 'right';
  ctx.fillText('HOSTED BY', RIGHT, 48);
  drawContainedImage(ctx, builderLogo, RIGHT - 520, 60, 520, 96, 'right');

  // Top Divider Hairline
  ctx.fillStyle = '#2B2B30';
  ctx.fillRect(0, 188, WIDTH, 1.5);

  // 3. Modular Corner Tile Clusters (Using real /logo/Picture1..12 PNG tiles)
  const tileSize = 74;
  const tlY = 190;
  const tlCluster: Array<[number, number, HTMLImageElement | null]> = [
    [2, 0, pic8],
    [3, 0, pic5],
    [1, 1, pic2],
    [2, 1, pic6],
    [3, 1, pic10],
    [4, 1, pic1],
    [0, 2, pic9],
    [1, 2, pic4],
    [0, 3, pic3],
    [0, 4, pic11],
  ];
  for (const [col, row, img] of tlCluster) {
    if (img) {
      ctx.drawImage(img, col * tileSize, tlY + row * tileSize, tileSize, tileSize);
    }
  }

  const brRightEdge = WIDTH - 44;
  const brCluster: Array<[number, number, HTMLImageElement | null]> = [
    [3, 1, pic1],
    [2, 1, pic10],
    [1, 1, pic7],
    [2, 2, pic2],
    [1, 2, pic4],
    [2, 3, pic6],
    [1, 3, pic9],
  ];
  for (const [colFromRight, rowFromBottom, img] of brCluster) {
    if (img) {
      ctx.drawImage(
        img,
        brRightEdge - colFromRight * tileSize,
        HEIGHT - rowFromBottom * tileSize,
        tileSize,
        tileSize
      );
    }
  }

  // 4. Center Certificate Typography
  ctx.font = '500 22px "IBM Plex Mono", "JetBrains Mono", monospace';
  ctx.fillStyle = '#6FE751';
  ctx.textAlign = 'center';
  ctx.fillText('AWS RE:INVENT WATCH & BUILD PARTY • DHULE', cx, 282);

  ctx.font = '800 62px "Schibsted Grotesk", "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText('CERTIFICATE OF PARTICIPATION', cx, 360);

  // Smooth Multi-Color Gradient Accent Bar
  const barW = 476;
  const barX = cx - barW / 2;
  const barY = 404;
  const barGrad = ctx.createLinearGradient(barX, barY, barX + barW, barY);
  barGrad.addColorStop(0, '#FF6201');
  barGrad.addColorStop(0.28, '#FF4D8B');
  barGrad.addColorStop(0.54, '#B052FE');
  barGrad.addColorStop(0.78, '#3FB1FF');
  barGrad.addColorStop(1, '#6FE751');
  ctx.fillStyle = barGrad;
  drawRoundedRectPath(ctx, barX, barY, barW, 8, 4);
  ctx.fill();

  ctx.font = '400 21px "IBM Plex Mono", "JetBrains Mono", monospace';
  ctx.fillStyle = '#A7A7AD';
  ctx.fillText('THIS IS PROUDLY PRESENTED TO', cx, 476);

  // Recipient Name (Always formatted in "Aa Bb Cc" Title Case regardless of DB casing)
  const displayName = formatTitleCaseName(data.fullName);
  ctx.fillStyle = '#FFFFFF';
  drawFitCenteredText(
    ctx,
    displayName,
    cx,
    584,
    1440,
    92,
    44,
    (s) => `400 ${s}px "Great Vibes", "Brush Script MT", "Segoe Script", cursive`
  );

  // Pink Name Underline Rule
  ctx.fillStyle = '#FF4D8B';
  ctx.fillRect(cx - 500, 618, 1000, 2.5);

  // College & Builder ID Row with Orange Separator Bullet
  const collegeText = (data.college || 'AWS Community Builder').trim();
  const builderText = `Builder ID: @${(data.builderId || 'builder').trim()}`;
  const sepText = '  •  ';

  let metaFontSize = 26;
  const maxMetaW = 1480;
  ctx.font = `400 ${metaFontSize}px "IBM Plex Mono", "JetBrains Mono", monospace`;
  while (
    metaFontSize > 16 &&
    ctx.measureText(collegeText + sepText + builderText).width > maxMetaW
  ) {
    metaFontSize -= 1;
    ctx.font = `400 ${metaFontSize}px "IBM Plex Mono", "JetBrains Mono", monospace`;
  }

  const wCollege = ctx.measureText(collegeText).width;
  const wSep = ctx.measureText(sepText).width;
  const wBuilder = ctx.measureText(builderText).width;
  const totalMetaW = wCollege + wSep + wBuilder;
  const metaStartX = cx - totalMetaW / 2;

  ctx.textAlign = 'left';
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText(collegeText, metaStartX, 672);
  ctx.fillStyle = '#FF6201';
  ctx.fillText(sepText, metaStartX + wCollege, 672);
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText(builderText, metaStartX + wCollege + wSep, 672);

  // Recognition Paragraph
  ctx.textAlign = 'center';
  ctx.font = '400 26px "Schibsted Grotesk", "DM Sans", system-ui, sans-serif';
  ctx.fillStyle = '#D6D6DA';
  ctx.fillText(
    'In recognition of verified attendance and active participation at the',
    cx,
    740
  );

  ctx.font = '700 33px "Schibsted Grotesk", "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText('AWS re:Invent Watch & Build Party Dhule 2026', cx, 786);

  ctx.font = '400 25px "Schibsted Grotesk", "DM Sans", system-ui, sans-serif';
  ctx.fillStyle = '#A7A7AD';
  ctx.fillText(
    'held on 04 December 2026 at Hotel Anand Regency Riverfront, featuring global AWS keynote screenings,',
    cx,
    834
  );
  ctx.fillText(
    'the Multi-Agent Systems on AWS technical session by Abhishek Maurya, and community cloud challenges.',
    cx,
    872
  );

  // 5. Footer Hairline & Signature / Seal / Credential Row (aligned strictly to MARGIN = 120 .. RIGHT = 1880)
  ctx.fillStyle = '#2B2B30';
  ctx.fillRect(MARGIN, 922, RIGHT - MARGIN, 1.5);

  // Left: Expressive Autograph Signature (Soham Chaudhari) + Leader Title
  ctx.textAlign = 'left';
  ctx.font = '400 88px "Mrs Saint Delafield", "Brush Script MT", "Segoe Script", cursive';
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText('Soham Chaudhari', MARGIN, 1020);

  ctx.fillStyle = '#555555';
  ctx.fillRect(MARGIN, 1036, 460, 1.5);

  ctx.font = '700 22px "Schibsted Grotesk", "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText('SOHAM CHAUDHARI', MARGIN, 1074);

  ctx.font = '500 17px "IBM Plex Mono", "JetBrains Mono", monospace';
  ctx.fillStyle = '#FF6201';
  ctx.fillText('AWS Student Builder Group Dhule (Leader)', MARGIN, 1104);

  // Center: Verified 2x2 Tile Mosaic Seal (/logo/Picture9, 12, 3, 6)
  const sealTile = 76;
  const sealX = cx - sealTile;
  const sealY = 946;
  if (pic9) ctx.drawImage(pic9, sealX, sealY, sealTile, sealTile);
  if (pic12) ctx.drawImage(pic12, sealX + sealTile, sealY, sealTile, sealTile);
  if (pic3) ctx.drawImage(pic3, sealX, sealY + sealTile, sealTile, sealTile);
  if (pic6) ctx.drawImage(pic6, sealX + sealTile, sealY + sealTile, sealTile, sealTile);

  ctx.textAlign = 'center';
  ctx.font = '500 16px "IBM Plex Mono", "JetBrains Mono", monospace';
  ctx.fillStyle = '#6FE751';
  ctx.fillText('VERIFIED · 2026 · DHULE', cx, sealY + sealTile * 2 + 26);

  // Right: Verification Metadata (aligned flush with RIGHT = 1880)
  ctx.textAlign = 'right';
  ctx.font = '400 15px "IBM Plex Mono", "JetBrains Mono", monospace';
  ctx.fillStyle = '#A7A7AD';
  ctx.fillText('CERTIFICATE ID', RIGHT, 962);

  ctx.font = '500 27px "IBM Plex Mono", "JetBrains Mono", monospace';
  ctx.fillStyle = '#6FE751';
  ctx.fillText(data.certificateId || `CERT-${data.registrationId.toUpperCase()}`, RIGHT, 998);

  ctx.font = '400 15px "IBM Plex Mono", "JetBrains Mono", monospace';
  ctx.fillStyle = '#A7A7AD';
  ctx.fillText('PASS ID • DATE ISSUED', RIGHT, 1044);

  const passStr = (data.registrationId || 'RIV-26-0000').toUpperCase();
  const dateStr = formatIssuedDate(data.issuedAt);
  const sepMeta = ' • ';
  ctx.font = '400 19px "IBM Plex Mono", "JetBrains Mono", monospace';
  const wDate = ctx.measureText(dateStr).width;
  const wSepMeta = ctx.measureText(sepMeta).width;

  ctx.fillStyle = '#FFFFFF';
  ctx.fillText(dateStr, RIGHT, 1076);
  ctx.fillStyle = '#FF6201';
  ctx.fillText(sepMeta, RIGHT - wDate, 1076);
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText(passStr, RIGHT - wDate - wSepMeta, 1076);

  // 6. Bottom Sponsor & Verification Box (Enlarged for clarity, centered to cx = 1000)
  const dockW = 1410;
  const dockX = cx - dockW / 2; // 295 .. 1705 (centered; clears bottom-right tiles at 1734)
  const dockY = 1142;
  const dockH = 186;

  ctx.strokeStyle = '#4A4A54';
  ctx.lineWidth = 2;
  ctx.strokeRect(dockX, dockY, dockW, dockH);

  const col1W = 445;
  const col2W = 520;
  ctx.fillStyle = '#34343D';
  ctx.fillRect(dockX + col1W, dockY + 1, 1.5, dockH - 2);
  ctx.fillRect(dockX + col1W + col2W, dockY + 1, 1.5, dockH - 2);

  // Uniform eyebrow baseline across all 3 columns
  const eyebrowY = dockY + 36;

  // Col 1: Title Sponsor (Enlarged Hackmamba-white.png)
  ctx.textAlign = 'center';
  ctx.font = '500 15.5px "IBM Plex Mono", "JetBrains Mono", monospace';
  ctx.fillStyle = '#B8B8C2';
  ctx.fillText('POWERED BY • TITLE SPONSOR', dockX + col1W / 2, eyebrowY);
  drawContainedImage(ctx, hackmambaLogo, dockX + 38, dockY + 54, col1W - 76, 108, 'center');

  // Col 2: Event Portal & Verification
  const col2Cx = dockX + col1W + col2W / 2;
  ctx.font = '500 15.5px "IBM Plex Mono", "JetBrains Mono", monospace';
  ctx.fillStyle = '#B8B8C2';
  ctx.fillText('EVENT PORTAL & VERIFICATION', col2Cx, eyebrowY);

  ctx.font = '700 26px "Schibsted Grotesk", "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText('AWS Student Builder Group Dhule', col2Cx, dockY + 100);

  ctx.font = '400 17.5px "IBM Plex Mono", "JetBrains Mono", monospace';
  ctx.fillStyle = '#B8B8C2';
  ctx.fillText('reinvent.awssbgdhule.in/feedback', col2Cx, dockY + 138);

  // Col 3: Community Partner (Enlarged ARIF-white.png)
  const col3X = dockX + col1W + col2W;
  const col3W = dockW - col1W - col2W;
  ctx.font = '500 15.5px "IBM Plex Mono", "JetBrains Mono", monospace';
  ctx.fillStyle = '#B8B8C2';
  ctx.fillText('COMMUNITY PARTNER', col3X + col3W / 2, eyebrowY);
  drawContainedImage(ctx, arifLogo, col3X + 46, dockY + 46, col3W - 92, 124, 'center');

  return canvas.toDataURL('image/png', 1.0);
}
