import React from "react";
import { Box, Stack } from "@mui/material";
import LeadChartFilters from "./ChartFilters";
import { statsBoxSx, toolbarSx } from "../styles";
import JobsStats from "./JobsStats";

export default function ChartToolbar({
  admin,
  showStats,
  onToggleStats,
  filters,
  users,
  teams,
  onReset,
  savedViews,
  dateBasis,
}) {
  return (
    <Stack direction="column" alignItems="stretch" spacing={1.5} sx={toolbarSx}>
      <LeadChartFilters
        showStats={showStats}
        onToggleStats={onToggleStats}
        dateFilter={filters.dateFilter}
        onDateFilterChange={filters.changeDateFilter}
        dateRange={filters.dateRange}
        onDateRangeChange={filters.setDateRange}
        onQuickRangeSelect={filters.selectQuickRange}
        users={users}
        teams={teams}
        selectedUsers={filters.selectedUsers}
        onUsersChange={filters.setSelectedUsers}
        onReset={onReset}
        savedViews={savedViews}
      />

      {showStats && (
        <Box sx={[statsBoxSx, { width: "100%" }]}>
          <JobsStats
            users={filters.selectedUsers}
            dateRange={filters.dateRange}
            isAdmin={admin}
            dateBasis={dateBasis}
          />
        </Box>
      )}
    </Stack>
  );
}