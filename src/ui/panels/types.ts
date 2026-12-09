import type { FeedSnapshot } from '../mockFeed';
import type { UiModuleKey } from '../uiBridge';

/* ============================================================
 * 四个业务面板的统一句柄
 *   - Hud 只依赖这个接口，不关心面板内部 DOM；
 *   - update() 每秒被 mockFeed 快照驱动；
 *   - activate() 在 Tab 显示后调用（图表在这里补 resize）；
 *   - dispose() 清理图表与监听。
 * ============================================================ */

export interface PanelHandle {
  id: UiModuleKey;
  el: HTMLElement;
  update(feed: FeedSnapshot): void;
  activate(): void;
  deactivate(): void;
  dispose(): void;
}