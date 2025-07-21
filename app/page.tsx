"use client";

import { useState } from "react";
import { AppLayout } from "@/layout/AppLayout";
import { DataCatalogView } from "@/components/views/DataCatalogView";
import { ColumnDetailView } from "@/components/views/ColumnDetailView";
import { ChatView } from "@/components/views/ChatView";
import { DataLineageView } from "@/components/views/DataLineageView";
import { Dataset, Column } from "@/data/mockData";

type View = "catalog" | "lineage" | "chat" | "users" | "settings" | "column-detail";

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
      case "lineage":
        return <DataLineageView />;
      case "chat":
        return <ChatView />;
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
      case "users":
        return (
          <div className="flex items-center justify-center h-64">
            <p className="text-muted-foreground">Users management coming soon...</p>
          </div>
        );
      case "settings":
        return (
          <div className="flex items-center justify-center h-64">
            <p className="text-muted-foreground">Settings panel coming soon...</p>
          </div>
        );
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