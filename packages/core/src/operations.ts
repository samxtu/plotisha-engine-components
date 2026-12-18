/**
 * GraphQL documents used by the components. Every field here exists in the
 * Plotisha Engine schema (schema/engine-schema.gql); CI checks them against it.
 */

export const PROJECT_WITH_MAP_QUERY = /* GraphQL */ `
  query PlotishaProjectWithMap($project: String!) {
    engineProject(idOrSlug: $project) {
      id
      slug
      name
      region
      district
      ward
      location
      status
      center { lat lng }
      plotStats { total available reserved sold }
      priceRange { min max }
      primaryImageUrl
      plotishaVerified
      isDemo
      isTest
    }
    engineProjectMap(idOrSlug: $project)
  }
`;

export const PLOT_QUERY = /* GraphQL */ `
  query PlotishaPlot($id: String!) {
    enginePlot(id: $id) {
      id
      projectId
      plotNumber
      blockNumber
      status
      price
      areaSize
      calculatedAreaSize
      plotUsage
      location
      center { lat lng }
      images { id url thumbnailUrl isPrimary }
      paymentTemplate { downPayment installmentAmount installmentFrequency numberOfInstallments }
      project { id name slug plotishaVerified }
    }
  }
`;

export const PLOTS_QUERY = /* GraphQL */ `
  query PlotishaPlots($project: String!, $filter: EnginePlotFilter, $pagination: EnginePagination, $sort: EnginePlotSort) {
    enginePlots(projectIdOrSlug: $project, filter: $filter, pagination: $pagination, sort: $sort) {
      total
      limit
      offset
      hasMore
      nodes { id plotNumber blockNumber status price areaSize plotUsage }
    }
  }
`;

export const COMPANY_QUERY = /* GraphQL */ `
  query PlotishaCompany {
    engineCompany { id name slug email phone website logoUrl description }
  }
`;

export const SUBMIT_INQUIRY_MUTATION = /* GraphQL */ `
  mutation PlotishaSubmitInquiry($input: EngineInquiryInput!) {
    engineSubmitInquiry(input: $input) {
      inquiry { id status inquiryType isTest createdAt }
      errors { field message }
    }
  }
`;
