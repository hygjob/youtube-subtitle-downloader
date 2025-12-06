import express from 'express';
import cors from 'cors';
import { spawn } from 'child_process';
import { mkdtemp, readFile, rm } from 'fs/promises';
import { tmpdir } from 'os';
import { join } from 'path';

const app = express();
const PORT = 3001;

app.use(cors());
app.use(express.json());

// Extract video ID from YouTube URL
const extractVideoId = (url) => {
  url = url.trim();
  
  const patterns = [
    /(?:youtube\.com\/watch\?v=)([a-zA-Z0-9_-]{11})/,
    /(?:youtu\.be\/)([a-zA-Z0-9_-]{11})/,
    /(?:youtube\.com\/embed\/)([a-zA-Z0-9_-]{11})/,
    /(?:youtube\.com\/v\/)([a-zA-Z0-9_-]{11})/,
    /(?:youtube\.com\/shorts\/)([a-zA-Z0-9_-]{11})/,
    /^([a-zA-Z0-9_-]{11})$/
  ];
  
  for (const pattern of patterns) {
    const match = url.match(pattern);
    if (match) {
      return match[1];
    }
  }
  return null;
};

// Format seconds to timestamp
const formatTime = (seconds) => {
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = Math.floor(seconds % 60);
  
  if (hrs > 0) {
    return `${hrs.toString().padStart(2, '0')}:${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  }
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
};

// Run yt-dlp command
const runYtDlp = (args) => {
  return new Promise((resolve, reject) => {
    const process = spawn('yt-dlp', args);
    let stdout = '';
    let stderr = '';
    
    process.stdout.on('data', (data) => {
      stdout += data.toString();
    });
    
    process.stderr.on('data', (data) => {
      stderr += data.toString();
    });
    
    process.on('close', (code) => {
      if (code === 0) {
        resolve(stdout);
      } else {
        reject(new Error(stderr || `yt-dlp exited with code ${code}`));
      }
    });
    
    process.on('error', (err) => {
      reject(err);
    });
  });
};

// Parse JSON3 subtitle format (cleanest format from YouTube)
const parseJson3Subtitles = (content) => {
  const data = JSON.parse(content);
  const segments = [];
  
  if (!data.events) return segments;
  
  for (const event of data.events) {
    // Skip events without segments or append events (just line breaks)
    if (!event.segs || event.aAppend) continue;
    
    // Skip metadata events (no wWinId means it's a header event)
    if (event.wWinId === undefined && event.id !== undefined) continue;
    
    const text = event.segs
      .map(seg => seg.utf8 || '')
      .join('')
      .replace(/\n/g, ' ')
      .trim();
    
    // Skip empty segments
    if (!text) continue;
    
    const startMs = event.tStartMs || 0;
    const durationMs = event.dDurationMs || 0;
    
    segments.push({
      start: startMs / 1000,
      duration: durationMs / 1000,
      text
    });
  }
  
  return segments;
};

// Parse SRT subtitle format (fallback)
const parseSrtSubtitles = (content) => {
  const segments = [];
  const blocks = content.split(/\n\n+/);
  
  for (const block of blocks) {
    const lines = block.trim().split('\n');
    if (lines.length < 2) continue;
    
    const timeLineIndex = lines.findIndex(l => l.includes('-->'));
    if (timeLineIndex === -1) continue;
    
    const timeLine = lines[timeLineIndex];
    const timeMatch = timeLine.match(/(\d{2}):(\d{2}):(\d{2})[,.](\d{3})\s*-->\s*(\d{2}):(\d{2}):(\d{2})[,.](\d{3})/);
    
    if (timeMatch) {
      const startSec = parseInt(timeMatch[1]) * 3600 + parseInt(timeMatch[2]) * 60 + parseInt(timeMatch[3]) + parseInt(timeMatch[4]) / 1000;
      const endSec = parseInt(timeMatch[5]) * 3600 + parseInt(timeMatch[6]) * 60 + parseInt(timeMatch[7]) + parseInt(timeMatch[8]) / 1000;
      
      const text = lines.slice(timeLineIndex + 1)
        .join(' ')
        .replace(/<[^>]+>/g, '')
        .trim();
      
      if (text) {
        segments.push({
          start: startSec,
          duration: endSec - startSec,
          text
        });
      }
    }
  }
  
  return segments;
};

// Get transcript endpoint
app.post('/api/transcript', async (req, res) => {
  let tempDir = null;
  
  try {
    const { url } = req.body;
    
    if (!url) {
      return res.status(400).json({ error: 'YouTube URL is required' });
    }
    
    const videoId = extractVideoId(url);
    
    if (!videoId) {
      return res.status(400).json({ error: 'Invalid YouTube URL' });
    }

    console.log(`Fetching transcript for video: ${videoId}`);
    
    // Create temp directory
    tempDir = await mkdtemp(join(tmpdir(), 'yt-subs-'));
    const outputTemplate = join(tempDir, 'subs');
    
    // Get video title first
    let videoTitle = '';
    try {
      const titleOutput = await runYtDlp([
        '--get-title',
        `https://www.youtube.com/watch?v=${videoId}`
      ]);
      videoTitle = titleOutput.trim();
      console.log(`Video title: ${videoTitle}`);
    } catch (e) {
      console.log('Could not get video title');
    }
    
    // Download English subtitles in JSON3 format (cleanest for auto-generated)
    try {
      await runYtDlp([
        '--write-sub',
        '--write-auto-sub',
        '--sub-lang', 'en',
        '--sub-format', 'json3',
        '--skip-download',
        '-o', outputTemplate,
        `https://www.youtube.com/watch?v=${videoId}`
      ]);
    } catch (e) {
      console.error('yt-dlp error:', e.message);
      return res.status(404).json({ error: 'No English subtitles found for this video' });
    }
    
    // Find the subtitle file
    const { readdir } = await import('fs/promises');
    const files = await readdir(tempDir);
    
    // Prefer JSON3 format, fallback to SRT
    let subFile = files.find(f => f.endsWith('.json3'));
    if (!subFile) {
      subFile = files.find(f => f.endsWith('.srt'));
    }
    
    if (!subFile) {
      return res.status(404).json({ error: 'No English subtitles found for this video' });
    }
    
    console.log(`Found subtitle file: ${subFile}`);
    
    // Read and parse subtitle file
    const subContent = await readFile(join(tempDir, subFile), 'utf-8');
    
    let segments;
    if (subFile.endsWith('.json3')) {
      segments = parseJson3Subtitles(subContent);
    } else {
      segments = parseSrtSubtitles(subContent);
    }
    
    if (segments.length === 0) {
      return res.status(404).json({ error: 'Could not parse subtitles' });
    }
    
    console.log(`Parsed ${segments.length} segments`);
    
    // Format transcript
    const formattedTranscript = segments.map(seg => ({
      timestamp: formatTime(seg.start),
      offsetSeconds: seg.start,
      duration: seg.duration,
      text: seg.text
    }));
    
    // Create plain text version
    const plainText = formattedTranscript.map(item => item.text).join(' ');
    
    // Create timestamped text version
    const timestampedText = formattedTranscript
      .map(item => `[${item.timestamp}] ${item.text}`)
      .join('\n');
    
    // Determine caption type from filename
    const captionType = subFile.includes('.en.') && !subFile.includes('auto') ? 'Manual' : 'Auto-generated';
    
    res.json({
      videoId,
      videoTitle,
      transcript: formattedTranscript,
      plainText,
      timestampedText,
      totalSegments: formattedTranscript.length,
      captionType
    });
    
  } catch (error) {
    console.error('Error fetching transcript:', error);
    res.status(500).json({ 
      error: 'Failed to fetch subtitles: ' + (error.message || 'Unknown error')
    });
  } finally {
    // Cleanup temp directory
    if (tempDir) {
      try {
        await rm(tempDir, { recursive: true, force: true });
      } catch (e) {
        console.error('Failed to cleanup temp dir:', e);
      }
    }
  }
});

app.get('/health', (req, res) => {
  res.json({ status: 'ok' });
});

app.listen(PORT, () => {
  console.log(`🚀 Server running on http://localhost:${PORT}`);
});
