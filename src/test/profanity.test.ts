import { describe, expect, it } from 'vitest';
import { checkProfanity, checkRoutineProfanity } from '@/lib/profanity';

describe('filtro de lenguaje ofensivo', () => {
  it('acepta texto vacío', () => {
    expect(checkProfanity('').hasProfanity).toBe(false);
    expect(checkProfanity('   ').hasProfanity).toBe(false);
  });

  it('detecta groserías en español, con y sin acentos', () => {
    expect(checkProfanity('esto es una mierda').hasProfanity).toBe(true);
    expect(checkProfanity('Eres un IMBÉCIL').detectedWords).toContain('imbécil');
  });

  it('detecta groserías en inglés', () => {
    expect(checkProfanity('what the fuck').hasProfanity).toBe(true);
  });

  it('NO bloquea palabras legítimas que contienen una grosería (músculo, computadora)', () => {
    expect(checkProfanity('Trabaja cada músculo del tren inferior').hasProfanity).toBe(false);
    expect(checkProfanity('Registra tu progreso en la computadora').hasProfanity).toBe(false);
    expect(checkProfanity('Press de banca y clases de yoga').hasProfanity).toBe(false);
  });

  it('revisa título, descripción y ejercicios de una rutina', () => {
    const ok = checkRoutineProfanity('Fullbody', 'Rutina completa', ['Sentadillas 3x15', 'Plancha 3x30s']);
    expect(ok.hasProfanity).toBe(false);
    const bad = checkRoutineProfanity('Fullbody', 'Rutina completa', ['Sentadillas', 'pinche burpees']);
    expect(bad.hasProfanity).toBe(true);
    expect(bad.message).toMatch(/inapropiado/i);
  });
});
