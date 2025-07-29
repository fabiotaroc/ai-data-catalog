"use client";

import { useState } from "react";
import { AppLayout } from "@/layout/AppLayout";
import { DataCatalogView } from "@/components/views/DataCatalogView";
import { DataLineageView } from "@/components/views/DataLineageView";
import { DatabaseConnectionsView } from "@/components/views/DatabaseConnectionsView";
import { ChatView } from "@/components/views/ChatView";
import { ColumnDetailView } from "@/components/views/ColumnDetailView";
import { GitHubSettingsView } from "@/components/views/GitHubSettingsView";
import { Dataset, Column } from "@/data/mockData";

type View = "catalog" | "lineage" | "connections" | "chat" | "column-detail" | "settings";

export default function App() {
  const [currentView, setCurrentView] = useState<View>("catalog");
  const [selectedDataset, setSelectedDataset] = useState<Dataset | null>(null);
  const [selectedColumn, setSelectedColumn] = useState<Column | null>(null);

  const handleNavigate = (view: string) => {
    setCurrentView(view as View);
    // Reset selection when navigating away from column detail
    if (view !== "column-detail") {
      setSelectedDataset(null);
      setSelectedColumn(null);
    }
  };

  const handleViewColumn = (dataset: Dataset, column: Column) => {
    console.log('handleViewColumn called with dataset:', dataset.name, 'column:', column.name);
    setSelectedDataset(dataset);
    setSelectedColumn(column);
    setCurrentView("column-detail");
  };

  const handleBackToCatalog = () => {
    setCurrentView("catalog");
    setSelectedDataset(null);
    setSelectedColumn(null);
  };

  const renderCurrentView = () => {
    switch (currentView) {
      case "catalog":
        return <DataCatalogView onViewColumn={handleViewColumn} />;
      case "chat":
        return <ChatView />;
      case "lineage":
        return <DataLineageView />;
      case "connections":
        return <DatabaseConnectionsView />;
      case "column-detail":
        return selectedDataset && selectedColumn ? (
          <ColumnDetailView
            dataset={selectedDataset}
            column={selectedColumn}
            onBack={handleBackToCatalog}
          />
        ) : (
          <DataCatalogView onViewColumn={handleViewColumn} />
        );
      case "settings":
        return <GitHubSettingsView />;
      default:
        return <DataCatalogView onViewColumn={handleViewColumn} />;
    }
  };

  return (
    <AppLayout currentView={currentView} onNavigate={handleNavigate}>
      {renderCurrentView()}
    </AppLayout>
  );
}