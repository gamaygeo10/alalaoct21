import { Component, OnInit } from '@angular/core';
import { FirebaseService } from './services/firebase.service';
import { CloudinaryService } from './services/cloudinary.service';
import { ToastController } from '@ionic/angular';

@Component({
  selector: 'app-sync-test',
  template: `
    <ion-content>
      <ion-header>
        <ion-toolbar>
          <ion-title>Cloudinary Sync Test</ion-title>
        </ion-toolbar>
      </ion-header>
      
      <div class="ion-padding">
        <h2>Cloudinary Synchronization Test</h2>
        
        <ion-button expand="block" (click)="testVideoUpload()" [disabled]="loading">
          <ion-icon name="cloud-upload" slot="start"></ion-icon>
          Test Video Upload
        </ion-button>
        
        <ion-button expand="block" (click)="testVideoRename()" [disabled]="loading">
          <ion-icon name="create" slot="start"></ion-icon>
          Test Video Rename
        </ion-button>
        
        <ion-button expand="block" (click)="testVideoDelete()" [disabled]="loading">
          <ion-icon name="trash" slot="start"></ion-icon>
          Test Video Delete
        </ion-button>
        
        <ion-button expand="block" (click)="testSync()" [disabled]="loading">
          <ion-icon name="refresh" slot="start"></ion-icon>
          Test Manual Sync
        </ion-button>
        
        <ion-button expand="block" (click)="testCloudinaryList()" [disabled]="loading">
          <ion-icon name="list" slot="start"></ion-icon>
          Test Cloudinary List
        </ion-button>
        
        <ion-button expand="block" (click)="testFirestoreList()" [disabled]="loading">
          <ion-icon name="document" slot="start"></ion-icon>
          Test Firestore List
        </ion-button>
        
        <div *ngIf="loading" class="ion-text-center">
          <ion-spinner></ion-spinner>
          <p>{{loadingMessage}}</p>
        </div>
        
        <div *ngIf="results.length > 0" class="results">
          <h3>Test Results:</h3>
          <ion-card *ngFor="let result of results">
            <ion-card-header>
              <ion-card-title>{{result.test}}</ion-card-title>
              <ion-card-subtitle>{{result.status}}</ion-card-subtitle>
            </ion-card-header>
            <ion-card-content>
              <pre>{{result.details}}</pre>
            </ion-card-content>
          </ion-card>
        </div>
      </div>
    </ion-content>
  `,
  styles: [`
    .results {
      margin-top: 20px;
    }
    pre {
      white-space: pre-wrap;
      font-size: 12px;
    }
  `]
})
export class SyncTestComponent implements OnInit {
  loading = false;
  loadingMessage = '';
  results: any[] = [];

  constructor(
    private firebaseService: FirebaseService,
    private cloudinaryService: CloudinaryService,
    private toastCtrl: ToastController
  ) {}

  ngOnInit() {
    console.log('Sync test component initialized');
  }

  async testVideoUpload() {
    this.loading = true;
    this.loadingMessage = 'Testing video upload...';
    
    try {
      // Create a test video file (dummy data)
      const testVideoData = new Uint8Array([0x00, 0x00, 0x00, 0x20, 0x66, 0x74, 0x79, 0x70]);
      const testFile = new File([testVideoData], 'test-video.mp4', { type: 'video/mp4' });
      
      const result = await this.firebaseService.uploadVideoToCloudinary(testFile, 'Test Video Upload');
      
      this.addResult('Video Upload', 'SUCCESS', {
        id: result.id,
        cloudinaryPublicId: result.cloudinaryPublicId,
        videoUrl: result.videoUrl,
        title: result.title
      });
      
      await this.showToast('Video upload test completed successfully');
    } catch (error) {
      this.addResult('Video Upload', 'FAILED', { error: error.message });
      await this.showToast('Video upload test failed');
    } finally {
      this.loading = false;
    }
  }

  async testVideoRename() {
    this.loading = true;
    this.loadingMessage = 'Testing video rename...';
    
    try {
      // Get the first video from Firestore
      const videos = await this.firebaseService.debugGetVideos();
      if (videos.length === 0) {
        throw new Error('No videos found to rename');
      }
      
      const video = videos[0];
      const newTitle = `Renamed Video ${Date.now()}`;
      
      // Update in both Cloudinary and Firestore
      const success = await this.firebaseService.updateVideoMetadata(video.id, { title: newTitle });
      
      if (success) {
        this.addResult('Video Rename', 'SUCCESS', {
          videoId: video.id,
          oldTitle: video.title,
          newTitle: newTitle,
          cloudinaryPublicId: video.cloudinaryPublicId
        });
        await this.showToast('Video rename test completed successfully');
      } else {
        throw new Error('Update returned false');
      }
    } catch (error) {
      this.addResult('Video Rename', 'FAILED', { error: error.message });
      await this.showToast('Video rename test failed');
    } finally {
      this.loading = false;
    }
  }

  async testVideoDelete() {
    this.loading = true;
    this.loadingMessage = 'Testing video delete...';
    
    try {
      // Get the first video from Firestore
      const videos = await this.firebaseService.debugGetVideos();
      if (videos.length === 0) {
        throw new Error('No videos found to delete');
      }
      
      const video = videos[0];
      
      // Delete from both Cloudinary and Firestore
      const success = await this.firebaseService.deleteVideoFromCloudinary(video.id);
      
      if (success) {
        this.addResult('Video Delete', 'SUCCESS', {
          videoId: video.id,
          title: video.title,
          cloudinaryPublicId: video.cloudinaryPublicId
        });
        await this.showToast('Video delete test completed successfully');
      } else {
        throw new Error('Delete returned false');
      }
    } catch (error) {
      this.addResult('Video Delete', 'FAILED', { error: error.message });
      await this.showToast('Video delete test failed');
    } finally {
      this.loading = false;
    }
  }

  async testSync() {
    this.loading = true;
    this.loadingMessage = 'Testing manual sync...';
    
    try {
      const result = await this.firebaseService.syncVideosWithCloudinary();
      
      this.addResult('Manual Sync', 'SUCCESS', {
        added: result.added,
        updated: result.updated,
        deleted: result.deleted,
        totalChanges: result.added + result.updated + result.deleted
      });
      
      await this.showToast(`Sync test completed: ${result.added} added, ${result.updated} updated, ${result.deleted} deleted`);
    } catch (error) {
      this.addResult('Manual Sync', 'FAILED', { error: error.message });
      await this.showToast('Sync test failed');
    } finally {
      this.loading = false;
    }
  }

  async testCloudinaryList() {
    this.loading = true;
    this.loadingMessage = 'Testing Cloudinary video list...';
    
    try {
      const user = this.firebaseService.getCurrentUser();
      if (!user) {
        throw new Error('User not authenticated');
      }
      
      const videos = await this.cloudinaryService.listUserVideos(user.uid);
      
      this.addResult('Cloudinary List', 'SUCCESS', {
        count: videos.length,
        videos: videos.map(v => ({
          public_id: v.public_id,
          title: v.context?.title || 'No title',
          created_at: v.created_at,
          duration: v.duration
        }))
      });
      
      await this.showToast(`Found ${videos.length} videos in Cloudinary`);
    } catch (error) {
      this.addResult('Cloudinary List', 'FAILED', { error: error.message });
      await this.showToast('Cloudinary list test failed');
    } finally {
      this.loading = false;
    }
  }

  async testFirestoreList() {
    this.loading = true;
    this.loadingMessage = 'Testing Firestore video list...';
    
    try {
      const videos = await this.firebaseService.debugGetVideos();
      
      this.addResult('Firestore List', 'SUCCESS', {
        count: videos.length,
        videos: videos.map(v => ({
          id: v.id,
          title: v.title,
          cloudinaryPublicId: v.cloudinaryPublicId,
          createdAt: v.createdAt
        }))
      });
      
      await this.showToast(`Found ${videos.length} videos in Firestore`);
    } catch (error) {
      this.addResult('Firestore List', 'FAILED', { error: error.message });
      await this.showToast('Firestore list test failed');
    } finally {
      this.loading = false;
    }
  }

  private addResult(test: string, status: string, details: any) {
    this.results.unshift({
      test,
      status,
      details: JSON.stringify(details, null, 2),
      timestamp: new Date().toISOString()
    });
  }

  private async showToast(message: string) {
    const toast = await this.toastCtrl.create({
      message,
      duration: 3000,
      position: 'bottom'
    });
    await toast.present();
  }
}
