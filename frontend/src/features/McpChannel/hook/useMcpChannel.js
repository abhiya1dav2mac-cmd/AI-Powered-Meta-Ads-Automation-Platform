import { useState, useEffect, useCallback } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import {
  fetchMcpStatus,
  verifyHandshakeThunk,
  selectAccountThunk,
  disconnectMcpThunk,
} from '../../../store/mcp.slice.js';
import { mcpService } from '../service/mcp.service.js';

export function useMcpChannel(workspaceId = 'default') {
  const dispatch = useDispatch();
  const { connection, mcpServerUrl, ngrokHttpsUrl, redirectUri, loading, error } =
    useSelector((state) => state.mcp);

  const [showToolsDrawer, setShowToolsDrawer] = useState(false);

  const isConnected = connection?.handshakeStatus === 'connected';
  const handshakeSteps = connection?.handshakeSteps || {};

  useEffect(() => {
    const onMessage = (event) => {
      if (event.data?.type === 'META_MCP_OAUTH_RESULT') {
        dispatch(fetchMcpStatus(workspaceId));
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [dispatch, workspaceId]);

  const startFacebookOAuth = useCallback(async () => {
    try {
      const data = await mcpService.getOAuthUrl(workspaceId);
      if (data?.oauthUrl) {
        window.open(data.oauthUrl, 'MetaMcpOAuthPopup', 'width=640,height=740');
      }
    } catch (err) {
      alert('Failed to start Meta OAuth: ' + (err.response?.data?.error || err.message));
    }
  }, [workspaceId]);

  const verifyHandshake = useCallback(() => {
    dispatch(verifyHandshakeThunk(workspaceId));
  }, [dispatch, workspaceId]);

  const changeAdAccount = useCallback(
    (adAccountId) => {
      dispatch(selectAccountThunk({ adAccountId, workspaceId }));
    },
    [dispatch, workspaceId]
  );

  const disconnectMcp = useCallback(() => {
    dispatch(disconnectMcpThunk(workspaceId));
  }, [dispatch, workspaceId]);

  return {
    connection,
    mcpServerUrl,
    ngrokHttpsUrl,
    redirectUri,
    loading,
    error,
    isConnected,
    handshakeSteps,
    showToolsDrawer,
    setShowToolsDrawer,
    startFacebookOAuth,
    verifyHandshake,
    changeAdAccount,
    disconnectMcp,
  };
}