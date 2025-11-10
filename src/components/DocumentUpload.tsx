import React, { useState, useCallback, useRef, useEffect } from 'react';
import { uploadDocument, getAnalysisStatus, getAnalysisResult, AnalysisResult } from '../services/api';
import { 
  Box, Typography, Button, CircularProgress, 
  Paper, List, ListItem, ListItemText,
  Alert, Chip, TextField, IconButton, Stack
} from '@mui/material';
import { styled } from '@mui/material/styles';
import SendIcon from '@mui/icons-material/Send';
import AttachFileIcon from '@mui/icons-material/AttachFile';
import SmartToyIcon from '@mui/icons-material/SmartToy';
import PersonIcon from '@mui/icons-material/Person';
import WarningIcon from '@mui/icons-material/Warning';

// Styled components
const MessageContainer = styled(Paper)(({ theme }) => ({
  padding: theme.spacing(2),
  marginBottom: theme.spacing(2),
  maxWidth: '80%',
  borderRadius: 12,
}));

const UserMessage = styled(MessageContainer)(({ theme }) => ({
  backgroundColor: '#e1f5fe',
  alignSelf: 'flex-end',
  borderTopRightRadius: 4,
}));

const BotMessage = styled(MessageContainer)(({ theme }) => ({
  backgroundColor: '#f5f5f5',
  alignSelf: 'flex-start',
  borderTopLeftRadius: 4,
}));

const ChatContainer = styled(Box)(({ theme }) => ({
  display: 'flex',
  flexDirection: 'column',
  height: '100%',
  overflow: 'hidden',
}));

const MessagesArea = styled(Box)(({ theme }) => ({
  flexGrow: 1,
  overflowY: 'auto',
  padding: theme.spacing(2),
  display: 'flex',
  flexDirection: 'column',
  gap: theme.spacing(2),
}));

const InputArea = styled(Box)(({ theme }) => ({
  padding: theme.spacing(2),
  borderTop: `1px solid ${theme.palette.divider}`,
  backgroundColor: theme.palette.background.paper,
  display: 'flex',
  alignItems: 'center',
  gap: theme.spacing(1),
}));

// Message types for our chat
interface Message {
  id: string;
  type: 'user' | 'bot';
  content: React.ReactNode;
}

const DocumentUpload: React.FC = () => {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [messages, setMessages] = useState<Message[]>([
    {
      id: '1',
      type: 'bot',
      content: (
        <Box>
          <Typography variant="h6" sx={{ fontWeight: 'bold', mb: 1 }}>
            👋 Welcome to MedScript AI
          </Typography>
          <Typography variant="body2">
            I am your intelligent medical document assistant. I can analyze prescriptions, lab results, discharge summaries, and other medical documents to provide you with clear, actionable insights.
          </Typography>
          <Typography variant="body2" sx={{ mt: 1 }}>
            Simply upload a medical document, and I will provide a comprehensive analysis including key findings, safety alerts, and recommended next steps.
          </Typography>
        </Box>
      )
    }
  ]);
  
  const fileInputRef = useRef<HTMLInputElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const pollingIntervalRef = useRef<NodeJS.Timeout | null>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  const handleFileChange = useCallback((event: React.ChangeEvent<HTMLInputElement>) => {
    if (event.target.files && event.target.files[0]) {
      const file = event.target.files[0];
      setSelectedFile(file);
      
      // Add a message showing the selected file
      setMessages(prev => [...prev, {
        id: Date.now().toString(),
        type: 'user',
        content: (
          <Box>
            <Typography variant="body2" sx={{ fontWeight: 'bold' }}>
              📄 Document Selected
            </Typography>
            <Typography variant="body2" sx={{ mt: 0.5 }}>
              {file.name}
            </Typography>
            <Typography variant="caption" sx={{ display: 'block', mt: 0.5, opacity: 0.7 }}>
              Size: {(file.size / 1024).toFixed(2)} KB
            </Typography>
          </Box>
        )
      }]);
      
      setTimeout(scrollToBottom, 100);
    }
  }, []);

  const pollAnalysisStatus = useCallback(async (documentId: string, thinkingMsgId: string) => {
    try {
      const statusResult = await getAnalysisStatus(documentId);

      if (statusResult.status === 'completed') {
        if (pollingIntervalRef.current) {
          clearInterval(pollingIntervalRef.current);
        }
        const result = await getAnalysisResult(documentId);
        setMessages(prev => {
          const filtered = prev.filter(msg => msg.id !== thinkingMsgId);
          return [...filtered, {
            id: Date.now().toString(),
            type: 'bot',
            content: renderAnalysisResult(result)
          }];
        });
        setIsLoading(false);
        setTimeout(scrollToBottom, 100);
      } else if (statusResult.status === 'failed') {
        if (pollingIntervalRef.current) {
          clearInterval(pollingIntervalRef.current);
        }
        const errorMsg = statusResult.message || 'Analysis failed.';
        setMessages(prev => {
          const filtered = prev.filter(msg => msg.id !== thinkingMsgId);
          return [...filtered, {
            id: Date.now().toString(),
            type: 'bot',
            content: (
              <Alert severity="error" sx={{ width: '100%' }}>
                {errorMsg}
              </Alert>
            )
          }];
        });
        setIsLoading(false);
        setTimeout(scrollToBottom, 100);
      }
    } catch (err) {
      if (pollingIntervalRef.current) {
        clearInterval(pollingIntervalRef.current);
      }
      console.error('Polling error:', err);
      setIsLoading(false);
    }
  }, []);

  const handleFileUpload = useCallback(async () => {
    if (!selectedFile) {
      return;
    }

    setMessages(prev => [...prev, {
      id: Date.now().toString(),
      type: 'user',
      content: (
        <Typography variant="body2">
          Please analyze this document for me.
        </Typography>
      )
    }]);
    
    setTimeout(scrollToBottom, 100);
    
    setIsLoading(true);
    
    const thinkingMsgId = Date.now().toString();
    setMessages(prev => [...prev, {
      id: thinkingMsgId,
      type: 'bot',
      content: (
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <CircularProgress size={20} />
          <Typography variant="body2">Analyzing your document with AI...</Typography>
        </Box>
      )
    }]);
    
    setTimeout(scrollToBottom, 100);
    
    try {
      const uploadResponse = await uploadDocument(selectedFile);
      
      pollingIntervalRef.current = setInterval(() => {
        pollAnalysisStatus(uploadResponse.document_id, thinkingMsgId);
      }, 5000);

    } catch (err: any) {
      const errorMsg = err.response?.data?.detail || 'An error occurred during upload.';
      
      setMessages(prev => {
        const filtered = prev.filter(msg => msg.id !== thinkingMsgId);
        return [...filtered, {
          id: Date.now().toString(),
          type: 'bot',
          content: (
            <Alert severity="error" sx={{ width: '100%' }}>
              {errorMsg}
            </Alert>
          )
        }];
      });
      
      console.error('Upload error:', err);
      setIsLoading(false);
      setTimeout(scrollToBottom, 100);
    }
  }, [selectedFile, pollAnalysisStatus]);

  useEffect(() => {
    return () => {
      if (pollingIntervalRef.current) {
        clearInterval(pollingIntervalRef.current);
      }
    };
  }, []);

  const renderAnalysisResult = (result: AnalysisResult) => {
    return (
      <Box sx={{ width: '100%' }}>
        {/* Header with Document Type */}
        <Paper sx={{ p: 2, mb: 2, background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)', color: 'white', borderRadius: 2 }}>
          <Typography variant="h6" gutterBottom sx={{ fontWeight: 'bold', mb: 0.5 }}>
            📋 {result.document_type.charAt(0).toUpperCase() + result.document_type.slice(1)} Analysis
          </Typography>
          <Typography variant="caption" sx={{ opacity: 0.9 }}>
            Comprehensive medical document analysis powered by AI
          </Typography>
        </Paper>
        
        {/* Summary Section */}
        <Paper sx={{ p: 2, mb: 2, bgcolor: '#f8f9ff', borderLeft: '4px solid #667eea', borderRadius: 1 }}>
          <Typography variant="subtitle2" gutterBottom sx={{ fontWeight: 'bold', color: '#667eea', mb: 1 }}>
            ✨ Summary
          </Typography>
          <Typography variant="body2" sx={{ lineHeight: 1.8, color: '#333' }}>
            {result.summary}
          </Typography>
        </Paper>
        
        {/* Key Findings Section */}
        <Paper sx={{ p: 2, mb: 2, bgcolor: '#fff8f0', borderRadius: 1 }}>
          <Typography variant="subtitle2" gutterBottom sx={{ fontWeight: 'bold', color: '#f57c00', mb: 1 }}>
            🎯 Key Findings
          </Typography>
          <List sx={{ pl: 0 }}>
            {result.key_findings.map((finding, index) => (
              <ListItem key={index} sx={{ pl: 0, py: 0.5 }}>
                <Box sx={{ mr: 1, color: '#f57c00', fontWeight: 'bold', minWidth: '20px' }}>•</Box>
                <ListItemText primary={finding} sx={{ m: 0 }} primaryTypographyProps={{ variant: 'body2' }} />
              </ListItem>
            ))}
          </List>
        </Paper>
        
        {/* Next Steps Section */}
        {result.next_steps && result.next_steps.length > 0 && (
          <Paper sx={{ p: 2, mb: 2, bgcolor: '#e8f5e9', borderLeft: '4px solid #4caf50', borderRadius: 1 }}>
            <Typography variant="subtitle2" gutterBottom sx={{ fontWeight: 'bold', color: '#4caf50', mb: 1 }}>
              📝 Recommended Next Steps
            </Typography>
            <List sx={{ pl: 0 }}>
              {result.next_steps.map((step, index) => (
                <ListItem key={index} sx={{ pl: 0, py: 0.5 }}>
                  <Box sx={{ mr: 1, color: '#4caf50', fontWeight: 'bold', minWidth: '20px' }}>✓</Box>
                  <ListItemText primary={step} sx={{ m: 0 }} primaryTypographyProps={{ variant: 'body2' }} />
                </ListItem>
              ))}
            </List>
          </Paper>
        )}
        
        {/* Extracted Entities Section */}
        <Paper sx={{ p: 2, mb: 2, bgcolor: '#f3e5f5', borderRadius: 1 }}>
          <Typography variant="subtitle2" gutterBottom sx={{ fontWeight: 'bold', color: '#7b1fa2', mb: 1 }}>
            🔍 Extracted Medical Entities
          </Typography>
          <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
            {result.extracted_entities.map((entity, index) => (
              <Chip 
                key={index}
                label={`${entity.entity_type}: ${entity.entity_value}`}
                size="small"
                sx={{ 
                  bgcolor: '#fff',
                  borderColor: '#7b1fa2',
                  color: '#7b1fa2',
                  fontWeight: 500,
                  border: '1px solid #7b1fa2'
                }}
                title={`Confidence: ${(entity.confidence_score * 100).toFixed(0)}%`}
              />
            ))}
          </Stack>
        </Paper>
        
        {/* Safety Assessment Section */}
        <Paper sx={{ p: 2, bgcolor: '#fce4ec', borderLeft: '4px solid #c2185b', borderRadius: 1 }}>
          <Typography variant="subtitle2" gutterBottom sx={{ fontWeight: 'bold', color: '#c2185b', mb: 1, display: 'flex', alignItems: 'center' }}>
            <WarningIcon sx={{ mr: 1, fontSize: '1.2rem' }} />
            Safety Assessment
          </Typography>
          <List sx={{ pl: 0 }}>
            {result.safety_assessment.map((alert, index) => (
              <ListItem key={index} sx={{ 
                py: 1, 
                px: 1.5,
                bgcolor: alert.severity === 'high' ? '#ffebee' : 
                        alert.severity === 'major' ? '#fff8e1' : 
                        alert.severity === 'critical' ? '#ffcdd2' : '#f5f5f5',
                borderRadius: 1,
                mb: 1,
                border: `1px solid ${alert.severity === 'high' ? '#ef5350' : 
                                      alert.severity === 'major' ? '#fbc02d' : 
                                      alert.severity === 'critical' ? '#e53935' : '#bdbdbd'}`
              }}>
                <ListItemText 
                  primary={
                    <Typography variant="body2" fontWeight="bold" color={
                      alert.severity === 'high' ? 'error' : 
                      alert.severity === 'major' ? 'warning' : 
                      alert.severity === 'critical' ? 'error' : 'inherit'
                    } sx={{ mb: 0.5 }}>
                      {alert.title}
                    </Typography>
                  }
                  secondary={
                    <Box>
                      <Typography variant="caption" sx={{ mb: 0.5, display: 'block' }}>
                        {alert.description}
                      </Typography>
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mt: 0.5, flexWrap: 'wrap' }}>
                        <Chip 
                          label={alert.severity.toUpperCase()} 
                          size="small" 
                          color={alert.severity === 'high' ? 'error' : alert.severity === 'major' ? 'warning' : 'default'}
                          variant="outlined"
                        />
                        {alert.action_required && 
                          <Chip 
                            label="⚠️ Action Required" 
                            size="small" 
                            color="error"
                            variant="filled"
                          />
                        }
                      </Box>
                    </Box>
                  }
                />
              </ListItem>
            ))}
          </List>
        </Paper>
      </Box>
    );
  };

  const triggerFileInput = () => {
    fileInputRef.current?.click();
  };

  return (
    <ChatContainer>
      <MessagesArea>
        {messages.map((message) => (
          message.type === 'user' ? (
            <UserMessage key={message.id} elevation={1}>
              <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 1 }}>
                <PersonIcon color="primary" sx={{ mt: 0.5, flexShrink: 0 }} />
                <Box>{message.content}</Box>
              </Box>
            </UserMessage>
          ) : (
            <BotMessage key={message.id} elevation={1}>
              <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 1 }}>
                <SmartToyIcon color="secondary" sx={{ mt: 0.5, flexShrink: 0 }} />
                <Box sx={{ width: '100%' }}>{message.content}</Box>
              </Box>
            </BotMessage>
          )
        ))}
        <div ref={messagesEndRef} />
      </MessagesArea>
      
      <InputArea>
        <input
          type="file"
          ref={fileInputRef}
          onChange={handleFileChange}
          style={{ display: 'none' }}
          disabled={isLoading}
          accept=".pdf,.doc,.docx,.txt,.jpg,.jpeg,.png"
        />
        <IconButton 
          color="primary" 
          onClick={triggerFileInput}
          disabled={isLoading}
          title="Upload a medical document"
        >
          <AttachFileIcon />
        </IconButton>
        
        <TextField
          fullWidth
          placeholder={selectedFile ? `File selected: ${selectedFile.name}` : "Select a medical document to analyze"}
          disabled
          variant="outlined"
          size="small"
          sx={{ bgcolor: '#f5f5f5' }}
        />
        
        <Button
          variant="contained"
          color="primary"
          endIcon={<SendIcon />}
          onClick={handleFileUpload}
          disabled={!selectedFile || isLoading}
          sx={{ whiteSpace: 'nowrap' }}
        >
          {isLoading ? 'Analyzing...' : 'Analyze'}
        </Button>
      </InputArea>
    </ChatContainer>
  );
};

export default DocumentUpload;
