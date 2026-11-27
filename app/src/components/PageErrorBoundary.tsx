import { Component, type ErrorInfo, type ReactNode } from 'react';
import { useProgress } from '../state/progress';
import { useI18n } from '../state/use-i18n';

function PageError({ onReload }: { onReload: () => void }) {
  const { tr } = useI18n();
  const { persistent } = useProgress();
  return (
    <section>
      <h1>{tr('loi.tieuDe')}</h1>
      <p>{tr('loi.moTa')}</p>
      {!persistent && <p>{tr('loi.matTienDo')}</p>}
      <button type="button" onClick={onReload}>
        {tr('loi.taiLai')}
      </button>
    </section>
  );
}

interface Props {
  children: ReactNode;
  /** Mặc định tải lại cả trang; test truyền hàm giả. */
  onReload?: () => void;
}

/**
 * Bọc trang được tải lười: chunk tải hỏng hoặc trang ném lỗi khi render thì hiện thông báo đã dịch
 * và nút tải lại, thay vì làm trắng cả app. App đặt `key` theo trang nên đổi trang là xóa lỗi.
 */
export class PageErrorBoundary extends Component<Props, { error: Error | null }> {
  state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Lỗi khi hiển thị trang:', error, info.componentStack);
  }

  render() {
    if (this.state.error) return <PageError onReload={this.props.onReload ?? (() => window.location.reload())} />;
    return this.props.children;
  }
}
