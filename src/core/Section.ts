import type { Object3D } from 'three';
import { bus } from './EventBus';
import type { SectionLevel } from './types';

export class Section {
  private roof: Object3D | null = null;
  private southWall: Object3D | null = null;
  private level: SectionLevel = 'full';

  constructor() {
    bus.on('section:request', this.onSectionRequest);
  }

  get currentLevel(): SectionLevel {
    return this.level;
  }

  bind(root: Object3D): void {
    this.roof = root.getObjectByName('SEC_Roof') ?? null;
    this.southWall = root.getObjectByName('SEC_Wall_South') ?? null;
    this.applyVisibility();
  }

  setLevel(level: SectionLevel): void {
    if (level === this.level) return;
    this.level = level;
    this.applyVisibility();
    bus.emit('section:set', { level });
  }

  dispose(): void {
    bus.off('section:request', this.onSectionRequest);
  }

  private onSectionRequest = ({ level }: { level: SectionLevel }): void => {
    this.setLevel(level);
  };

  private applyVisibility(): void {
    const bothHidden = this.level === 'no-roof-no-wall';
    if (this.roof) this.roof.visible = !bothHidden && this.level !== 'no-roof';
    if (this.southWall) this.southWall.visible = !bothHidden && this.level !== 'no-wall';
  }
}
