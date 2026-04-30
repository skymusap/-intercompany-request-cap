import React from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { ShellBar } from '@ui5/webcomponents-react';
import RequestList from './pages/RequestList.jsx';
import RequestForm from './pages/RequestForm.jsx';
import RequestDetail from './pages/RequestDetail.jsx';

export default function App() {
  return (
    <BrowserRouter basename="/app">
      <ShellBar
        primaryTitle="Intercompany Request Management"
        secondaryTitle="SAP"
      />
      <div style={{ padding: '1rem' }}>
        <Routes>
          <Route path="/" element={<RequestList />} />
          <Route path="/new" element={<RequestForm mode="create" />} />
          <Route path="/edit/:id" element={<RequestForm mode="edit" />} />
          <Route path="/detail/:id" element={<RequestDetail />} />
        </Routes>
      </div>
    </BrowserRouter>
  );
}
