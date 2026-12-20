import { Component, OnInit, ViewChild, ChangeDetectionStrategy } from '@angular/core';
import { WebService } from '../web.service';
import { DialogComponent } from '../dialog/dialog.component';

@Component({
  selector: 'app-mydocument-page',
  standalone: false,
  templateUrl: './mydocument-page.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './mydocument-page.component.css'
})
export class MydocumentPageComponent implements OnInit {

  public documentsData: any[] = [];
  public allDocuments: any[] = [];
  public searchTerm = '';
  public activeFilter: 'all' | 'image' | 'pdf' = 'all';

  show = false;
  noData = false;
  isLoading = true;
  totalDocuments = 0;
  currentPage = 1;
  readonly PAGE_SIZE = 20;

  @ViewChild('Dialog') dialog: DialogComponent | any;

  constructor(private web: WebService) {
  }

  get totalPages(): number {
    return Math.max(1, Math.ceil((this.totalDocuments || 0) / this.PAGE_SIZE));
  }

  goToPage(page: number) {
    if (page < 1 || page > this.totalPages || page === this.currentPage || this.isLoading) return;
    this.getData(page);
  }

  getData(page: number = 1) {
    this.isLoading = true;
    this.web.getDocuments(page, this.PAGE_SIZE).subscribe({
      next: (response: any) => {
        const res = response;
        this.isLoading = false;
        if (res && res.status) {
          this.allDocuments = res.data || [];
          this.totalDocuments = res.total ?? this.allDocuments.length;
          this.currentPage = res.page ?? page;
          if (this.allDocuments.length === 0 && this.currentPage > 1) {
            this.getData(this.currentPage - 1);
            return;
          }
          this.filterDocuments();
        } else {
          this.filterDocuments();
        }
      },
      error: () => {
        this.isLoading = false;
        this.filterDocuments();
      }
    });
  }

  setFilter(filter: 'all' | 'image' | 'pdf') {
    this.activeFilter = filter;
    this.filterDocuments();
  }

  clearSearchAndFilter() {
    this.searchTerm = '';
    this.activeFilter = 'all';
    this.filterDocuments();
  }

  filterDocuments() {
    const q = this.searchTerm.toLowerCase().trim();
    this.documentsData = this.allDocuments.filter((doc: any) => {
      const matchesTitle = !q || (doc.title || '').toLowerCase().includes(q);
      if (!matchesTitle) return false;
      if (this.activeFilter === 'all') return true;
      const isImg = this.isImage(doc.document_url || doc.document);
      return this.activeFilter === 'image' ? isImg : !isImg;
    });
    this.show = this.documentsData.length > 0;
    this.noData = !this.isLoading && this.documentsData.length === 0;
  }

  openDialog(data: any) {
    this.dialog.showDialog = true;
    this.dialog.dialogData = data;
    this.dialog.parent_component = this;
  }

  getURL(source: any) {
    return this.web.serverIp + source;
  }

  ngOnInit() {
    this.getData();
  }

  isImage(fileUrl: string): boolean {
    if (!fileUrl) return false;
    const cleanUrl = fileUrl.split('?')[0].split('#')[0];
    const ext = cleanUrl.split('.').pop()?.toLowerCase();
    return ['jpg', 'jpeg', 'png', 'gif', 'webp'].includes(ext || '');
  }
}
