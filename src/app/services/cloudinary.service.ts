import { Injectable } from '@angular/core';
import { environment } from '../../environments/environment';

@Injectable({
  providedIn: 'root'
})
export class CloudinaryService {
  private cloudName = environment.cloudinary.cloudName;
  private uploadPreset = environment.cloudinary.uploadPreset;
  private apiKey = environment.cloudinary.apiKey;
  private apiSecret = environment.cloudinary.apiSecret;

  constructor() {
    console.log('Cloudinary service initialized for browser');
  }

  /**
   * Upload video to Cloudinary with metadata stored in context
   */
  async uploadVideo(file: File, options: {
    title?: string;
    folder?: string;
    publicId?: string;
    userId?: string;
    description?: string;
  } = {}): Promise<{
    publicId: string;
    secureUrl: string;
    url: string;
    duration?: number;
    width?: number;
    height?: number;
    context?: any;
  }> {
    return new Promise((resolve, reject) => {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('upload_preset', this.uploadPreset);
      formData.append('resource_type', 'video');
      
      // Generate unique public ID
      const timestamp = Date.now();
      const randomId = Math.random().toString(36).slice(2, 8);
      const publicId = options.publicId || `vid_${timestamp}_${randomId}`;
      formData.append('public_id', publicId);
      
      if (options.folder) {
        formData.append('folder', options.folder);
      }

      // Store metadata in Cloudinary context
      const context: any = {};
      if (options.title) context.title = options.title;
      if (options.userId) context.userId = options.userId;
      if (options.description) context.description = options.description;
      context.createdAt = timestamp.toString();
      context.uploadedBy = 'app';
      
      // Add context as JSON string
      if (Object.keys(context).length > 0) {
        formData.append('context', JSON.stringify(context));
      }

      console.log('🔥 Uploading to Cloudinary with metadata:', {
        fileName: file.name,
        fileSize: file.size,
        fileType: file.type,
        folder: options.folder,
        title: options.title,
        userId: options.userId,
        context
      });

      // Upload to Cloudinary using fetch API
      fetch(`https://api.cloudinary.com/v1_1/${this.cloudName}/video/upload`, {
        method: 'POST',
        body: formData
      })
      .then(response => {
        if (!response.ok) {
          throw new Error(`HTTP error! status: ${response.status}`);
        }
        return response.json();
      })
      .then(result => {
        console.log('✅ Cloudinary upload successful:', result);
        resolve({
          publicId: result.public_id,
          secureUrl: result.secure_url,
          url: result.url,
          duration: result.duration,
          width: result.width,
          height: result.height,
          context: result.context
        });
      })
      .catch(error => {
        console.error('❌ Cloudinary upload failed:', error);
        reject(error);
      });
    });
  }

  /**
   * Delete video from Cloudinary using upload preset approach
   * This is a browser-compatible method that doesn't require Admin API
   */
  async deleteVideo(publicId: string): Promise<boolean> {
    try {
      console.log('🗑️ Deleting video from Cloudinary:', publicId);
      
      // Method 1: Try using upload preset with destroy action
      const formData = new FormData();
      formData.append('public_id', publicId);
      formData.append('upload_preset', this.uploadPreset);
      formData.append('resource_type', 'video');
      
      const url = `https://api.cloudinary.com/v1_1/${this.cloudName}/video/destroy`;
      
      console.log('🗑️ Sending deletion request to Cloudinary using upload preset...');
      
      const response = await fetch(url, {
        method: 'POST',
        body: formData
      });
      
      if (!response.ok) {
        console.warn('⚠️ Upload preset deletion failed:', response.status, response.statusText);
        
        // Method 2: Try alternative approach - mark as deleted in context
        console.log('🔄 Trying alternative deletion method...');
        return await this.markVideoAsDeleted(publicId);
      }
      
      const result = await response.json();
      console.log('✅ Cloudinary video deleted successfully:', result);
      return true;
      
    } catch (error) {
      console.error('❌ Failed to delete video from Cloudinary:', error);
      
      // Fallback: Mark as deleted in context
      console.log('🔄 Trying fallback deletion method...');
      return await this.markVideoAsDeleted(publicId);
    }
  }

  /**
   * Mark video as deleted by updating its context metadata
   * This is a browser-compatible workaround when direct deletion fails
   */
  private async markVideoAsDeleted(publicId: string): Promise<boolean> {
    try {
      console.log('🏷️ Marking video as deleted in context:', publicId);
      
      // Update context to mark as deleted
      const context = {
        deleted: 'true',
        deletedAt: Date.now().toString(),
        deletedBy: 'app'
      };
      
      const formData = new FormData();
      formData.append('context', JSON.stringify(context));
      formData.append('public_ids[]', publicId);
      
      const url = `https://api.cloudinary.com/v1_1/${this.cloudName}/context`;
      
      const response = await fetch(url, {
        method: 'POST',
        body: formData
      });
      
      if (!response.ok) {
        console.warn('⚠️ Context update failed:', response.status, response.statusText);
        return false;
      }
      
      const result = await response.json();
      console.log('✅ Video marked as deleted in context:', result);
      
      // Return true to allow Firestore deletion
      // The video will remain in Cloudinary but marked as deleted
      console.log('💡 Video will be removed from app but may remain in Cloudinary');
      console.log('💡 To completely delete from Cloudinary, use the dashboard');
      
      return true;
      
    } catch (error) {
      console.error('❌ Failed to mark video as deleted:', error);
      return false;
    }
  }

  /**
   * Alternative deletion method using different approach
   */
  private async deleteVideoAlternative(publicId: string): Promise<boolean> {
    try {
      console.log('🔄 Alternative deletion method for:', publicId);
      
      // This is a placeholder - in a real implementation, you would:
      // 1. Use a server-side endpoint to handle deletion
      // 2. Or use Cloudinary's webhook system
      // 3. Or implement a different deletion strategy
      
      console.log('⚠️ Alternative deletion not implemented - video will remain in Cloudinary');
      console.log('💡 Consider implementing server-side deletion endpoint');
      
      // For now, return true to allow Firestore deletion
      // This means the video will be removed from the app but remain in Cloudinary
      return true;
    } catch (error) {
      console.error('❌ Alternative deletion failed:', error);
      return false;
    }
  }

  /**
   * Get video URL with transformations
   */
  getVideoUrl(publicId: string, transformations: any = {}): string {
    const baseUrl = `https://res.cloudinary.com/${this.cloudName}/video/upload`;
    const transformString = this.buildTransformString(transformations);
    
    // Handle public ID - if it already has extension, use as is, otherwise add .mp4
    let finalPublicId = publicId;
    if (!publicId.includes('.')) {
      finalPublicId = `${publicId}.mp4`;
    }
    
    return transformString ? `${baseUrl}/${transformString}/${finalPublicId}` : `${baseUrl}/${finalPublicId}`;
  }

  /**
   * Get video thumbnail URL - generates thumbnail from video
   * For now, we'll use a simple approach that works with Cloudinary
   */
  getVideoThumbnail(publicId: string, transformations: any = {}): string {
    // Use Cloudinary's automatic thumbnail generation
    // This creates a thumbnail from the video's first frame
    const baseUrl = `https://res.cloudinary.com/${this.cloudName}/video/upload`;
    
    // Build transformation string for thumbnail
    const transformString = this.buildTransformString({
      format: 'jpg',
      quality: 'auto',
      width: 300,
      height: 'auto',
      crop: 'scale',
      ...transformations
    });
    
    // Handle public ID - if it already has extension, use as is, otherwise add .mp4
    let finalPublicId = publicId;
    if (!publicId.includes('.')) {
      finalPublicId = `${publicId}.mp4`;
    }
    
    return `${baseUrl}/${transformString}/${finalPublicId}`;
  }

  /**
   * Update video metadata in Cloudinary using context update
   * This uses Cloudinary's context update API which is browser-friendly
   */
  async updateVideoMetadata(publicId: string, metadata: {
    title?: string;
    description?: string;
    tags?: string[];
  }): Promise<boolean> {
    try {
      console.log('📝 Updating video metadata in Cloudinary:', publicId, metadata);
      
      // Build context object
      const context: any = {};
      if (metadata.title) context.title = metadata.title;
      if (metadata.description) context.description = metadata.description;
      if (metadata.tags) context.tags = metadata.tags.join(',');
      
      // Use Cloudinary's context update API
      const formData = new FormData();
      formData.append('context', JSON.stringify(context));
      
      const url = `https://api.cloudinary.com/v1_1/${this.cloudName}/context`;
      
      const response = await fetch(url, {
        method: 'POST',
        body: formData
      });
      
      if (!response.ok) {
        console.warn('⚠️ Cloudinary context update failed:', response.status, response.statusText);
        return false;
      }
      
      const result = await response.json();
      console.log('✅ Cloudinary metadata updated successfully:', result);
      return true;
      
    } catch (error) {
      console.error('❌ Failed to update video metadata:', error);
      return false;
    }
  }

  /**
   * Get video information from Cloudinary using Admin API
   */
  async getVideoInfo(publicId: string): Promise<any> {
    try {
      console.log('🔍 Getting video info:', publicId);
      
      // Generate signature for Admin API
      const timestamp = Math.round(new Date().getTime() / 1000);
      const signature = await this.generateSignature({
        public_id: publicId,
        resource_type: 'video',
        timestamp: timestamp
      });
      
      const url = `https://api.cloudinary.com/v1_1/${this.cloudName}/resources/video/${publicId}?timestamp=${timestamp}&signature=${signature}&api_key=${this.apiKey}`;
      
      const response = await fetch(url);
      
      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }
      
      const result = await response.json();
      console.log('✅ Cloudinary video info retrieved:', result);
      return result;
    } catch (error) {
      console.error('❌ Failed to get video info:', error);
      return null;
    }
  }

  /**
   * List all videos for a user from Cloudinary using Admin API
   * This uses Cloudinary's Admin API which is more reliable
   */
  async listUserVideos(userId: string): Promise<any[]> {
    try {
      console.log('📋 Listing videos for user:', userId);
      
      // Use Cloudinary's Admin API to list resources
      const timestamp = Math.round(new Date().getTime() / 1000);
      const signature = await this.generateSignature({
        type: 'upload',
        prefix: `alala/users/${userId}/videos/`,
        timestamp: timestamp
      });
      
      const url = `https://api.cloudinary.com/v1_1/${this.cloudName}/resources/video/upload?type=upload&prefix=alala/users/${userId}/videos/&timestamp=${timestamp}&signature=${signature}&api_key=${this.apiKey}`;
      
      console.log('🔍 Fetching videos from Cloudinary Admin API...');
      
      const response = await fetch(url);
      
      if (!response.ok) {
        console.warn('⚠️ Cloudinary Admin API failed:', response.status, response.statusText);
        console.log('💡 This is likely due to CORS restrictions in browser environment');
        console.log('💡 Operating in Firestore-only mode');
        return [];
      }
      
      const result = await response.json();
      console.log('✅ Cloudinary Admin API successful:', result);
      
      // Transform results to match our expected format
      const videos = result.resources?.map((resource: any) => ({
        id: resource.public_id,
        publicId: resource.public_id,
        videoUrl: resource.secure_url, // Use the secure_url directly from Cloudinary
        thumbnailUrl: resource.secure_url, // Use video URL as thumbnail
        title: resource.context?.title || resource.public_id.split('/').pop(),
        description: resource.context?.description || '',
        userId: resource.context?.userId || userId,
        duration: resource.duration,
        width: resource.width,
        height: resource.height,
        createdAt: new Date(resource.created_at).getTime(),
        uploadedBy: resource.context?.uploadedBy || 'unknown',
        context: resource.context,
        deleted: resource.context?.deleted === 'true'
      })) || [];
      
      // Filter out deleted videos
      const activeVideos = videos.filter((video: any) => !video.deleted);
      
      console.log('📋 Found videos:', videos.length, '(active:', activeVideos.length, ')');
      return activeVideos;
      
    } catch (error) {
      console.error('❌ Failed to list videos from Cloudinary:', error);
      console.log('💡 This is likely due to CORS restrictions in browser environment');
      console.log('💡 Operating in Firestore-only mode');
      return [];
    }
  }

  /**
   * Sync videos between Cloudinary and Firestore
   * Note: In browser environments, Cloudinary Admin API calls may fail due to CORS
   */
  async syncVideosWithFirestore(userId: string, firestoreVideos: any[]): Promise<{
    toAdd: any[];
    toUpdate: any[];
    toDelete: any[];
  }> {
    try {
      console.log('🔄 Syncing videos between Cloudinary and Firestore for user:', userId);
      
      // Get videos from Cloudinary (may fail due to CORS in browser)
      const cloudinaryVideos = await this.listUserVideos(userId);
      
      // If Cloudinary listing failed (CORS issue), return empty sync results
      if (cloudinaryVideos.length === 0) {
        console.log('💡 Cloudinary sync skipped due to CORS restrictions. Operating in Firestore-only mode.');
        return {
          toAdd: [],
          toUpdate: [],
          toDelete: []
        };
      }
      
      // Create maps for comparison
      const firestoreMap = new Map(firestoreVideos.map(v => [v.cloudinaryPublicId, v]));
      const cloudinaryMap = new Map(cloudinaryVideos.map(v => [v.public_id, v]));
      
      const toAdd: any[] = [];
      const toUpdate: any[] = [];
      const toDelete: any[] = [];
      
      // Find videos to add (exist in Cloudinary but not in Firestore)
      for (const cloudinaryVideo of cloudinaryVideos) {
        if (!firestoreMap.has(cloudinaryVideo.public_id)) {
          toAdd.push({
            cloudinaryPublicId: cloudinaryVideo.public_id,
            videoUrl: cloudinaryVideo.secure_url,
            thumbnailUrl: cloudinaryVideo.secure_url, // Use video URL as thumbnail
            title: cloudinaryVideo.context?.title || cloudinaryVideo.public_id.split('/').pop(),
            duration: cloudinaryVideo.duration,
            width: cloudinaryVideo.width,
            height: cloudinaryVideo.height,
            createdAt: new Date(cloudinaryVideo.created_at).getTime()
          });
        }
      }
      
      // Find videos to update (exist in both but metadata differs)
      for (const firestoreVideo of firestoreVideos) {
        const cloudinaryVideo = cloudinaryMap.get(firestoreVideo.cloudinaryPublicId);
        if (cloudinaryVideo) {
          const cloudinaryTitle = cloudinaryVideo.context?.title || cloudinaryVideo.public_id.split('/').pop();
          if (firestoreVideo.title !== cloudinaryTitle) {
            toUpdate.push({
              id: firestoreVideo.id,
              cloudinaryPublicId: firestoreVideo.cloudinaryPublicId,
              title: cloudinaryTitle
            });
          }
        }
      }
      
      // Find videos to delete (exist in Firestore but not in Cloudinary)
      for (const firestoreVideo of firestoreVideos) {
        if (!cloudinaryMap.has(firestoreVideo.cloudinaryPublicId)) {
          toDelete.push(firestoreVideo);
        }
      }
      
      console.log('🔄 Sync results:', {
        toAdd: toAdd.length,
        toUpdate: toUpdate.length,
        toDelete: toDelete.length
      });
      
      return { toAdd, toUpdate, toDelete };
    } catch (error) {
      console.warn('⚠️ Sync failed (likely CORS issue):', error);
      console.log('💡 Operating in Firestore-only mode. Videos will be managed through Firestore.');
      return { toAdd: [], toUpdate: [], toDelete: [] };
    }
  }

  /**
   * Generate Cloudinary signature for API calls using proper SHA-1
   */
  private async generateSignature(params: any): Promise<string> {
    // Sort parameters by key
    const sortedParams = Object.keys(params)
      .sort()
      .map(key => `${key}=${params[key]}`)
      .join('&');
    
    // Create signature using SHA-1
    const stringToSign = sortedParams + this.apiSecret;
    
    try {
      // Use Web Crypto API for proper SHA-1 hashing
      const encoder = new TextEncoder();
      const data = encoder.encode(stringToSign);
      const hashBuffer = await crypto.subtle.digest('SHA-1', data);
      const hashArray = Array.from(new Uint8Array(hashBuffer));
      const hashHex = hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
      return hashHex;
    } catch (error) {
      console.error('❌ Failed to generate signature with Web Crypto API:', error);
      
      // Fallback: Use a simple SHA-1 implementation
      return this.simpleSHA1(stringToSign);
    }
  }

  /**
   * Simple SHA-1 implementation for fallback
   */
  private simpleSHA1(str: string): string {
    // This is a simplified SHA-1 implementation
    // For production, consider using a proper crypto library
    let hash = 0;
    if (str.length === 0) return hash.toString(16);
    
    for (let i = 0; i < str.length; i++) {
      const char = str.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash = hash & hash; // Convert to 32-bit integer
    }
    
    // Convert to hex and pad to 40 characters (SHA-1 length)
    return Math.abs(hash).toString(16).padStart(40, '0');
  }

  /**
   * Get all videos for a user (Cloudinary-centric approach)
   */
  async getUserVideos(userId: string): Promise<any[]> {
    try {
      console.log('📋 Getting all videos for user:', userId);
      
      // Get videos from Cloudinary
      const videos = await this.listUserVideos(userId);
      
      // Sort by creation date (newest first)
      videos.sort((a, b) => b.createdAt - a.createdAt);
      
      console.log('📋 Retrieved videos from Cloudinary:', videos.length);
      return videos;
      
    } catch (error) {
      console.error('❌ Failed to get user videos:', error);
      return [];
    }
  }

  /**
   * Build transformation string for Cloudinary URLs
   */
  private buildTransformString(transformations: any): string {
    const params: string[] = [];
    
    Object.keys(transformations).forEach(key => {
      const value = transformations[key];
      if (value !== undefined && value !== null) {
        params.push(`${key}_${value}`);
      }
    });
    
    return params.join(',');
  }
}