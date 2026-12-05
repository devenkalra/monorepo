import React from 'react';
import { Navigate, Route, Routes, useLocation, useParams } from 'react-router-dom';
import TripApp from './components/TripApp';
import { PublicTripView } from './components/TripCollaboration';
import NavLab from './navlab/NavLab';
import TripListPage from './workspace/TripListPage';
import TripSingleCanvasLayout from './workspace/TripSingleCanvasLayout';
import {
  CalendarView,
  IdeasView,
  ItineraryView,
  MediaDocsView,
  ReportView,
  TableView,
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
      <Route path="/trips/:tripId" element={<TripSingleCanvasLayout />}>
        <Route index element={<Navigate to="itinerary" replace />} />
        <Route path="itinerary" element={<ItineraryView />} />
        <Route path="ideas" element={<IdeasView />} />
        <Route path="calendar" element={<CalendarView />} />
        <Route path="table" element={<TableView />} />
        <Route path="media" element={<MediaDocsView />} />
        <Route path="documents" element={<Navigate to="../media" replace />} />
        <Route path="report" element={<ReportView />} />
      </Route>

      <Route path="/share/:token" element={<PublicTripView />} />
      <Route path="/nav-lab" element={<NavLab />} />
      <Route path="/legacy/*" element={<TripApp />} />
      <Route path="/:tripId" element={<LegacyTripIdRedirect />} />
      <Route path="*" element={<Navigate to="/trips" replace />} />
    </Routes>
  );
}
