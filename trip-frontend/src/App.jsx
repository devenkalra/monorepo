import React from 'react';
import { Navigate, Route, Routes, useLocation, useParams } from 'react-router-dom';
import TripApp from './components/TripApp';
import { PublicTripView } from './components/TripCollaboration';
import NavLab from './navlab/NavLab';
import TripListPage from './workspace/TripListPage';
import TripWorkspaceLayout from './workspace/TripWorkspaceLayout';
import {
  CalendarLens,
  DocumentsLens,
  ItineraryLens,
  ReportLens,
  TableLens,
} from './workspace/lenses';

function RootRedirect() {
  const { search } = useLocation();
  return <Navigate to={`/trips${search || ''}`} replace />;
}

function LegacyTripIdRedirect() {
  const { tripId } = useParams();
  if (/^\d+$/.test(tripId || '')) {
    return <Navigate to={`/trips/${tripId}/itinerary`} replace />;
  }
  return <Navigate to="/trips" replace />;
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<RootRedirect />} />
      <Route path="/trips" element={<TripListPage />} />
      <Route path="/trips/:tripId" element={<TripWorkspaceLayout />}>
        <Route index element={<Navigate to="itinerary" replace />} />
        <Route path="itinerary" element={<ItineraryLens />} />
        <Route path="table" element={<TableLens />} />
        <Route path="calendar" element={<CalendarLens />} />
        <Route path="documents" element={<DocumentsLens />} />
        <Route path="report" element={<ReportLens />} />
      </Route>

      <Route path="/share/:token" element={<PublicTripView />} />
      <Route path="/nav-lab" element={<NavLab />} />
      <Route path="/legacy/*" element={<TripApp />} />
      <Route path="/:tripId" element={<LegacyTripIdRedirect />} />
      <Route path="*" element={<Navigate to="/trips" replace />} />
    </Routes>
  );
}
